package main

import (
	"crypto/subtle"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed ui
var uiFS embed.FS

const appVersion = "1.3.0"

type Server struct {
	token string
	port  int

	mu        sync.Mutex
	store     *Store
	ipc       IPC
	active    string // profile ID currently shown on Discord
	start     int64  // timer start (unix seconds)
	lastErr   string
	lastPing  time.Time
	windowOn  bool
	quit      chan struct{}
	keepAlive bool      // dev mode: never exit on its own
	autoOn    string    // launcher profile switched on by itself
	autoFrom  string    // what was showing before that
	rotNext   time.Time // when the next profile in the rotation goes up
	rotIdx    int
	game      *prismGame // the Prism instance being played, if any
	gameSeen  string     // what was last shown for it (instance and icon)
	tray      *Tray      // the notification-area icon, nil if off
	quitOnce  sync.Once
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) hostOK(r *http.Request) bool {
	return r.Host == fmt.Sprintf("127.0.0.1:%d", s.port) || r.Host == fmt.Sprintf("localhost:%d", s.port)
}

func (s *Server) authed(r *http.Request) bool {
	c, err := r.Cookie("dst")
	return err == nil && subtle.ConstantTimeCompare([]byte(c.Value), []byte(s.token)) == 1
}

func (s *Server) api(method string, fn func(w http.ResponseWriter, r *http.Request)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) || !s.authed(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		if r.Method != method || (method == "POST" && r.Header.Get("X-DStatus") != "1") {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		fn(w, r)
	}
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	sub, _ := fs.Sub(uiFS, "ui")
	static := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		if t := r.URL.Query().Get("t"); t != "" && subtle.ConstantTimeCompare([]byte(t), []byte(s.token)) == 1 {
			http.SetCookie(w, &http.Cookie{Name: "dst", Value: s.token, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
			http.Redirect(w, r, "/", http.StatusFound)
			return
		}
		if !s.authed(r) {
			http.Error(w, "Open Legend Presence from its icon.", http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'")
		static.ServeHTTP(w, r)
	})
	mux.HandleFunc("/api/state", s.api("GET", s.hState))
	mux.HandleFunc("/api/save", s.api("POST", s.hSave))
	mux.HandleFunc("/api/apply", s.api("POST", s.hApply))
	mux.HandleFunc("/api/clear", s.api("POST", s.hClear))
	mux.HandleFunc("/api/quit", s.api("POST", s.hQuit))
	mux.HandleFunc("/api/open", s.api("POST", s.hOpen))
	mux.HandleFunc("/api/export-art", s.api("POST", s.hExportArt))
	mux.HandleFunc("/api/ping", s.api("POST", func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		s.lastPing, s.windowOn = time.Now(), true
		s.mu.Unlock()
		writeJSON(w, map[string]any{"ok": true})
	}))
	mux.HandleFunc("/api/bye", func(w http.ResponseWriter, r *http.Request) {
		if s.hostOK(r) && s.authed(r) {
			s.mu.Lock()
			s.windowOn = false
			s.mu.Unlock()
		}
	})
	return mux
}

type stateView struct {
	Store     *Store     `json:"store"`
	Active    string     `json:"active"`
	Start     int64      `json:"start"`
	Connected bool       `json:"connected"`
	User      string     `json:"user"`
	Error     string     `json:"error"`
	Version   string     `json:"version"`
	Game      *prismGame `json:"game"`
	Tray      bool       `json:"tray"` // a tray icon is showing
}

func (s *Server) view() stateView {
	return stateView{Store: s.store, Active: s.active, Start: s.start, Connected: s.ipc.Connected(),
		User: s.ipc.User, Error: s.lastErr, Version: appVersion, Game: s.game, Tray: s.tray != nil}
}

func (s *Server) hState(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	writeJSON(w, s.view())
}

func (s *Server) hSave(w http.ResponseWriter, r *http.Request) {
	var in Store
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&in); err != nil {
		http.Error(w, "bad data", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	seen := map[string]bool{}
	var ps []Profile
	for _, p := range in.Profiles {
		p.ID = strings.TrimSpace(p.ID)
		if p.ID == "" || seen[p.ID] || len(ps) >= 60 {
			continue
		}
		seen[p.ID] = true
		ps = append(ps, p)
	}
	s.store.AppID, s.store.AppName, s.store.AutoApply = strings.TrimSpace(in.AppID), strings.TrimSpace(in.AppName), in.AutoApply
	s.store.Profiles = ps
	if in.Theme != nil && len(in.Theme.Mode) <= 20 && len(in.Theme.Accent) <= 20 && len(in.Theme.Font) <= 20 {
		if in.Theme.Size != 0 && (in.Theme.Size < 80 || in.Theme.Size > 130) {
			in.Theme.Size = 100
		}
		s.store.Theme = in.Theme
	}
	oldLang, relocal := s.store.Lang, false
	if len(in.Lang) <= 8 {
		s.store.Lang = in.Lang
	}
	if s.store.Lang != oldLang {
		// While the first setup is open, the ready-made profiles follow the language.
		if !s.store.SetupDone && !in.SetupDone {
			s.store.relocalize(oldLang, s.store.Lang)
			relocal = true
		}
		setLang(uiFS, s.store.Lang)
	}
	var links []Link
	for _, l := range in.Links {
		u := strings.TrimSpace(l.URL)
		if len(links) < 12 && len(l.Kind) <= 20 && len(u) <= 256 && strings.HasPrefix(strings.ToLower(u), "https://") {
			links = append(links, Link{Kind: l.Kind, URL: u})
		}
	}
	s.store.Links = links
	if in.Tray != nil {
		t := *in.Tray
		s.store.Tray = &t
		if t {
			s.startTrayLocked()
		} else if s.tray != nil {
			s.tray.Close()
			s.tray = nil
		}
	}
	s.store.SetupDone = s.store.SetupDone || in.SetupDone
	rot := in.Rotate
	if rot.Every < 20 {
		rot.Every = 20
	}
	if rot.Every > 86400 {
		rot.Every = 86400
	}
	var ids []string
	for _, id := range rot.IDs {
		if s.store.find(id) != nil && len(ids) < 60 {
			ids = append(ids, id)
		}
	}
	rot.IDs = ids
	if !rot.On {
		s.rotNext = time.Time{}
	}
	s.store.Rotate = rot
	err := s.store.save()
	if s.tray != nil {
		s.tray.SetTip(s.tipLocked())
	}
	v := s.view()
	writeJSON(w, map[string]any{"ok": err == nil, "state": v, "relocalized": relocal})
}

// applyLocked sends a profile to Discord. If this Discord doesn't know
// status_display_type yet, it sends again without it and remembers that.
func (s *Server) applyLocked(id string, keepTimer bool) error {
	found := s.store.find(id)
	if found == nil {
		return fmt.Errorf("that profile no longer exists")
	}
	filled := fill(*found, s.game)
	p := &filled
	start := time.Now().Unix()
	if keepTimer && s.active == id && s.start > 0 {
		start = s.start
	}
	if found.Launcher == "prism:game" && s.game != nil && s.game.Since > 0 {
		start = s.game.Since
	}
	withShow := s.store.StatusFixOK == nil || *s.store.StatusFixOK
	act, probs := p.Build(s.store, start, withShow)
	if len(probs) > 0 {
		return fmt.Errorf("%s", strings.Join(probs, "\n"))
	}
	err := s.ipc.SetActivity(p.clientID(s.store), act)
	if err != nil && withShow && act["status_display_type"] != nil && strings.Contains(err.Error(), "didn't accept") {
		delete(act, "status_display_type")
		if err2 := s.ipc.SetActivity(p.clientID(s.store), act); err2 == nil {
			f := false
			s.store.StatusFixOK = &f
			err = nil
		}
	} else if err == nil && act["status_display_type"] != nil && s.store.StatusFixOK == nil {
		t := true
		s.store.StatusFixOK = &t
	}
	if err != nil {
		return err
	}
	s.active, s.start = id, start
	s.store.LastActive = id
	_ = s.store.save()
	return nil
}

func (s *Server) hApply(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ID string `json:"id"`
	}
	_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in)
	s.mu.Lock()
	defer s.mu.Unlock()
	err := s.applyLocked(in.ID, true)
	s.lastErr = ""
	if err != nil {
		s.lastErr = err.Error()
	}
	writeJSON(w, map[string]any{"ok": err == nil, "error": s.lastErr, "state": s.view()})
}

func (s *Server) clearLocked() error {
	if s.active == "" {
		return nil
	}
	p := s.store.find(s.active)
	id := s.store.AppID
	if p != nil {
		id = p.clientID(s.store)
	}
	err := s.ipc.SetActivity(id, nil)
	s.active, s.start = "", 0
	s.ipc.Close()
	return err
}

func (s *Server) hClear(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.clearLocked()
	s.lastErr = ""
	writeJSON(w, map[string]any{"ok": true, "state": s.view()})
}

func (s *Server) hQuit(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	_ = s.clearLocked()
	s.mu.Unlock()
	writeJSON(w, map[string]any{"ok": true})
	go func() { time.Sleep(300 * time.Millisecond); s.stop() }()
}

// stop ends the app (from the window, or the tray's Quit).
func (s *Server) stop() { s.quitOnce.Do(func() { close(s.quit) }) }

// watch keeps the status alive if Discord restarts, and closes the app when
// its window is gone and no status is showing.
func (s *Server) watch() {
	t := time.NewTicker(5 * time.Second)
	defer t.Stop()
	idle := 0
	for {
		select {
		case <-s.quit:
			return
		case <-t.C:
		}
		s.mu.Lock()
		if s.active != "" && !s.ipc.Connected() {
			if err := s.applyLocked(s.active, true); err != nil {
				s.lastErr = fmt.Sprintf("Reconnecting to Discord: %s", err)
			} else {
				s.lastErr = ""
			}
		}
		s.checkLaunchersLocked()
		s.rotateLocked()
		window := s.windowOn && time.Since(s.lastPing) < 20*time.Second
		showing := s.active != ""
		keep := s.keepAlive || s.tray != nil
		s.tray.SetTip(s.tipLocked())
		s.mu.Unlock()
		if window || showing || keep {
			idle = 0
			continue
		}
		if idle++; idle >= 3 {
			return
		}
	}
}

// rotateLocked takes turns showing the profiles picked for rotation. It waits
// while a launcher profile is up, and only runs while a status is showing.
func (s *Server) rotateLocked() {
	r := s.store.Rotate
	if !r.On || len(r.IDs) < 2 || s.active == "" || s.autoOn != "" {
		return
	}
	now := time.Now()
	if s.rotNext.IsZero() {
		s.rotNext = now.Add(time.Duration(r.Every) * time.Second)
		return
	}
	if now.Before(s.rotNext) {
		return
	}
	s.rotNext = now.Add(time.Duration(r.Every) * time.Second)
	for i, id := range r.IDs {
		if id == s.active {
			s.rotIdx = i
		}
	}
	for tries := 0; tries < len(r.IDs); tries++ {
		s.rotIdx = (s.rotIdx + 1) % len(r.IDs)
		if err := s.applyLocked(r.IDs[s.rotIdx], false); err == nil {
			return
		}
	}
}

// checkLaunchersLocked shows a launcher's profile while that launcher is
// open, then puts back what was showing before once it closes.
func (s *Server) checkLaunchersLocked() {
	run := runningExes()
	s.game = detectPrismGame(run)
	seen := ""
	if s.game != nil {
		seen = s.game.key + "|" + s.game.Icon + "|" + s.game.Server
	}
	var open *Profile
	// A running Prism instance wins over the launcher profiles.
	for pass := 0; pass < 2 && open == nil; pass++ {
		for i := range s.store.Profiles {
			p := &s.store.Profiles[i]
			l := strings.ToLower(strings.TrimSpace(p.Launcher))
			if pass == 0 && l == "prism:game" && s.game != nil {
				open = p
				break
			}
			if pass == 1 && l != "" && l != "prism:game" && run[l] {
				open = p
				break
			}
		}
	}
	if open != nil {
		if s.autoOn == open.ID {
			// Already switched. A different instance, or its icon arriving, shows again.
			if open.Launcher == "prism:game" && s.active == open.ID && seen != s.gameSeen {
				if s.applyLocked(open.ID, false) == nil {
					s.gameSeen = seen
				}
			}
			return // if they picked something else by hand, leave it
		}
		if s.autoOn == "" {
			s.autoFrom = s.active
		}
		if err := s.applyLocked(open.ID, true); err == nil {
			s.autoOn = open.ID
			s.gameSeen = seen
		}
		return
	}
	if s.autoOn == "" {
		return
	}
	if s.active == s.autoOn {
		if s.autoFrom != "" && s.store.find(s.autoFrom) != nil {
			_ = s.applyLocked(s.autoFrom, false)
		} else {
			_ = s.clearLocked()
		}
	}
	s.autoOn, s.autoFrom = "", ""
}

// hOpen opens an https link in the default browser, so a button can be tested
// from the preview (Discord hides your own buttons from you).
func (s *Server) hOpen(w http.ResponseWriter, r *http.Request) {
	var req struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, map[string]any{"ok": false, "message": "Bad request."})
		return
	}
	u, err := url.Parse(strings.TrimSpace(req.URL))
	if err != nil || u.Scheme != "https" || u.Host == "" {
		writeJSON(w, map[string]any{"ok": false, "message": "Only https links can be opened."})
		return
	}
	if err := openLink(u.String()); err != nil {
		writeJSON(w, map[string]any{"ok": false, "message": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"ok": true})
}

// hExportArt saves the built-in pictures (512 px, the size Discord wants) to an
// "Art Assets" folder next to the app and opens it, ready to upload.
func (s *Server) hExportArt(w http.ResponseWriter, r *http.Request) {
	exe, err := os.Executable()
	if err != nil {
		writeJSON(w, map[string]any{"ok": false, "message": err.Error()})
		return
	}
	dir := filepath.Join(filepath.Dir(exe), "Art Assets")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		writeJSON(w, map[string]any{"ok": false, "message": err.Error()})
		return
	}
	ents, _ := fs.ReadDir(uiFS, "ui/assets")
	for _, e := range ents {
		b, err := fs.ReadFile(uiFS, "ui/assets/"+e.Name())
		if err != nil {
			continue
		}
		if err := os.WriteFile(filepath.Join(dir, e.Name()), b, 0o644); err != nil {
			writeJSON(w, map[string]any{"ok": false, "message": err.Error()})
			return
		}
	}
	_ = openFolder(dir)
	writeJSON(w, map[string]any{"ok": true, "dir": dir})
}

// ---- Tray icon

const (
	trayOpen  = 1
	trayStop  = 2
	trayQuitM = 3
	trayFirst = 100 // profiles start here
)

func (s *Server) tipLocked() string {
	if s.active == "" {
		return tr("Legend Presence: not showing")
	}
	if p := s.store.find(s.active); p != nil {
		return tr("Legend Presence: showing {0}", clip(p.Name, 40))
	}
	return "Legend Presence"
}

func (s *Server) trayMenu() []TrayItem {
	s.mu.Lock()
	defer s.mu.Unlock()
	items := []TrayItem{{ID: trayOpen, Text: tr("Open Legend Presence")}, {Sep: true}}
	for i, p := range s.store.Profiles {
		if i >= 25 {
			break
		}
		name := p.Name
		if name == "" {
			name = tr("Untitled")
		}
		items = append(items, TrayItem{ID: trayFirst + i, Text: clip(name, 40), Checked: p.ID == s.active})
	}
	items = append(items, TrayItem{Sep: true}, TrayItem{ID: trayStop, Text: tr("Stop showing"), Disabled: s.active == ""}, TrayItem{ID: trayQuitM, Text: tr("Quit")})
	return items
}

func (s *Server) trayPick(id int) {
	switch id {
	case trayOpen:
		FocusOrOpen("Legend Presence")
		return
	case trayQuitM:
		s.mu.Lock()
		_ = s.clearLocked()
		s.mu.Unlock()
		s.stop()
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if id == trayStop {
		_ = s.clearLocked()
		s.autoOn = ""
	} else if i := id - trayFirst; i >= 0 && i < len(s.store.Profiles) {
		if err := s.applyLocked(s.store.Profiles[i].ID, false); err != nil {
			s.lastErr = err.Error()
			s.tray.Notify(tr("Could not show that status"), clip(err.Error(), 200))
		} else {
			s.lastErr = ""
		}
	}
	s.tray.SetTip(s.tipLocked())
}

// startTrayLocked shows the tray icon if it is turned on and not showing yet.
func (s *Server) startTrayLocked() {
	if s.tray != nil || !s.store.trayOn() {
		return
	}
	s.tray = StartTray("LegendPresenceTray", s.tipLocked(), &Tray{Menu: s.trayMenu, OnPick: s.trayPick, OnClick: func() { FocusOrOpen("Legend Presence") }})
}
