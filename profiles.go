package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Profile is one saved status, like "Minecraft" or "Writing poetry".
type Profile struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Icon       string `json:"icon"`                   // built-in art key used for the sidebar and preview
	AppID      string `json:"appId"`                  // optional: overrides the main Application ID
	Type       int    `json:"type"`                   // 0 Playing, 2 Listening to, 3 Watching, 5 Competing in
	Show       int    `json:"show"`                   // what the member list shows: 0 app name, 1 second line, 2 description
	Details    string `json:"details"`                // description (first line)
	State      string `json:"state"`                  // second line
	LargeImage string `json:"largeImage"`             // asset key or https link
	ShowServer bool   `json:"showServer,omitempty"`   // Prism profiles: second line says which server you are on
	ServerBtn  bool   `json:"serverButton,omitempty"` // Prism profiles: a button that opens the server's page
	LargeText  string `json:"largeText"`
	SmallImage string `json:"smallImage"`
	SmallText  string `json:"smallText"`
	Timer      bool   `json:"timer"`
	Button1    string `json:"button1"`
	Button1URL string `json:"button1Url"`
	Button2    string `json:"button2"`
	Button2URL string `json:"button2Url"`
	Launcher   string `json:"launcher,omitempty"`   // exe name: shown by itself while that app is open
	DetailsURL string `json:"detailsUrl,omitempty"` // clicking the description opens this
	StateURL   string `json:"stateUrl,omitempty"`   // clicking the second line opens this
	LargeURL   string `json:"largeUrl,omitempty"`   // clicking the big picture opens this
	TimerMode  string `json:"timerMode,omitempty"`  // "" since it started, "clock" today's time, "end" counts down to TimerEnd
	TimerEnd   string `json:"timerEnd,omitempty"`   // HH:MM for the countdown
	PartySize  int    `json:"partySize,omitempty"`  // shows "(2 of 4)" after the second line
	PartyMax   int    `json:"partyMax,omitempty"`
}

// Rotate cycles through some profiles on a timer.
type Rotate struct {
	On    bool     `json:"on"`
	Every int      `json:"every"` // seconds, at least 20 (Discord's update limit)
	IDs   []string `json:"ids"`
}

type Store struct {
	AppID       string    `json:"appId"`
	AppName     string    `json:"appName"` // what the user named their Discord application, for the preview
	Profiles    []Profile `json:"profiles"`
	LastActive  string    `json:"lastActive"`
	AutoApply   bool      `json:"autoApply"`
	StatusFixOK *bool     `json:"statusFixOk,omitempty"` // false if this Discord version rejected status_display_type
	Launchers   bool      `json:"launchersAdded"`        // launcher profiles were added once
	Theme       *Theme    `json:"theme,omitempty"`       // the look picked in Settings
	Rotate      Rotate    `json:"rotate"`                // take turns showing profiles
	LogosV2     bool      `json:"logosV2"`               // built-in profiles moved to the logo library
	Lang        string    `json:"lang,omitempty"`        // language of the app, like "ar"; empty means English
	Links       []Link    `json:"links,omitempty"`       // your own links, for one-click buttons
	Tray        *bool     `json:"tray,omitempty"`        // keep running in the tray (nil means yes)
	SetupDone   bool      `json:"setupDone,omitempty"`   // the first-time setup was finished
	TrayHinted  bool      `json:"trayHinted,omitempty"`  // told once that closing the window keeps the app in the tray
}

// Link is one of your own pages, like your GitHub, saved once in Settings so
// any profile can get a button for it with one click.
type Link struct {
	Kind string `json:"kind"` // github, youtube, tiktok, twitch, kick, x, instagram, site
	URL  string `json:"url"`
}

func (s *Store) trayOn() bool { return s.Tray == nil || *s.Tray }

// Theme is a mode (the greys) plus an accent colour, both picked in Settings.
type Theme struct {
	Mode   string `json:"mode"`
	Accent string `json:"accent"`
	Font   string `json:"font,omitempty"` // the text font, like "bahnschrift"
	Size   int    `json:"size,omitempty"` // text size in percent, 90 to 125
}

var storeMu sync.Mutex

func dataDir() string {
	if d := os.Getenv("DSTATUS_DATA"); d != "" {
		return d
	}
	base, _ := os.UserConfigDir()
	return filepath.Join(base, "DiscordStatusApp")
}

func storePath() string  { return filepath.Join(dataDir(), "profiles.json") }
func backupPath() string { return filepath.Join(dataDir(), "profiles.backup.json") }

// readStoreFile reads one saved file. A file cut short or filled with zeros by
// a crash, or with something in it that doesn't belong, is an error.
func readStoreFile(path string) (*Store, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	s := &Store{}
	if err := json.Unmarshal(b, s); err != nil {
		return s, err
	}
	return s, nil
}

// readStore finds your saved profiles. If profiles.json is damaged or missing
// it uses the copy from the save before. The damaged file is kept beside it,
// never written over, so nothing in it is lost for good. nil means there is
// nothing saved yet.
func readStore() (s *Store, restored bool) {
	s, err := readStoreFile(storePath())
	if err == nil {
		return s, false
	}
	partly := s
	if !os.IsNotExist(err) {
		if s == nil { // it's there but can't be read, for example while another program has it open
			time.Sleep(300 * time.Millisecond)
			if s, err = readStoreFile(storePath()); err == nil {
				return s, false
			}
			partly = s
		}
		_ = os.Rename(storePath(), filepath.Join(dataDir(), "profiles.damaged-"+time.Now().Format("20060102-150405")+".json"))
	}
	if b, err := readStoreFile(backupPath()); err == nil && len(b.Profiles) > 0 {
		return b, true
	}
	// No copy. If only one field was wrong, the rest could still be read.
	var wrongType *json.UnmarshalTypeError
	if errors.As(err, &wrongType) && partly != nil && len(partly.Profiles) > 0 {
		return partly, true
	}
	return nil, false
}

// Launcher profiles switch on by themselves while that launcher is open.
func launcherProfiles() []Profile {
	return []Profile{
		prismGameProfile(),
		{ID: "prism", Name: "Prism Launcher", Icon: logoPrism, Type: 0, Show: 2, Details: "On Prism Launcher", State: "Minecraft", LargeImage: logoPrism, LargeText: "Prism Launcher", Timer: true, Launcher: "prismlauncher.exe"},
		{ID: "modrinth", Name: "Modrinth App", Icon: logoModrinth, Type: 0, Show: 2, Details: "On Modrinth", State: "Minecraft", LargeImage: logoModrinth, LargeText: "Modrinth App", Timer: true, Launcher: "modrinth app.exe"},
		{ID: "curseforge", Name: "CurseForge", Icon: logoCurseForge, Type: 0, Show: 2, Details: "On CurseForge", State: "Minecraft", LargeImage: logoCurseForge, LargeText: "CurseForge", Timer: true, Launcher: "curseforge.exe"},
	}
}

func defaultProfiles() []Profile {
	return []Profile{
		{ID: "minecraft", Name: "Minecraft", Icon: logoMinecraft, Type: 0, Show: 2, Details: "Minecraft", State: "Survival", LargeImage: logoMinecraft, LargeText: "Minecraft", Timer: true},
		{ID: "poetry", Name: "Poetry", Icon: "poetry", Type: 0, Show: 2, Details: "Poetry", State: "Writing poetry", LargeImage: "poetry", Timer: true},
		{ID: "gaming", Name: "Gaming", Icon: logoSteam, Type: 0, Show: 2, Details: "Gaming", State: "Just vibing", LargeImage: logoSteam, LargeText: "Steam", Timer: true},
		{ID: "music", Name: "Listening", Icon: logoSpotify, Type: 2, Show: 2, Details: "Some good music", State: "On Spotify", LargeImage: logoSpotify, LargeText: "Spotify", Timer: false},
		{ID: "watching", Name: "Watching", Icon: logoYouTube, Type: 3, Show: 2, Details: "YouTube", State: "Do not disturb", LargeImage: logoYouTube, LargeText: "YouTube", Timer: true},
		{ID: "live", Name: "Live on TikTok", Icon: logoTikTok, Type: 0, Show: 2, Details: "Live on TikTok", State: "Minecraft stream", LargeImage: logoTikTok, LargeText: "TikTok", Timer: true, Button1: "Watch the stream", Button1URL: "https://www.tiktok.com/"},
		{ID: "studying", Name: "Studying", Icon: "studying", Type: 0, Show: 2, Details: "Studying", State: "Locked in", LargeImage: "studying", Timer: true},
		{ID: "coding", Name: "Coding", Icon: logoVSCode, Type: 0, Show: 2, Details: "Coding", State: "Building an app", LargeImage: logoVSCode, LargeText: "VS Code", Timer: true},
	}
}

// loadStore reads profiles.json, or builds it from the old app's settings.json.
func loadStore() *Store {
	storeMu.Lock()
	defer storeMu.Unlock()
	// The installer can leave a note about how to start: with the ready-made
	// profiles (the default), with or without the launcher ones, or empty,
	// and the language picked in setup.
	first := struct {
		Profiles  string `json:"profiles"`
		Launchers *bool  `json:"launchers"`
		Lang      string `json:"lang"`
	}{}
	notePath := filepath.Join(dataDir(), "first-run.json")
	if b, err := os.ReadFile(notePath); err == nil {
		_ = json.Unmarshal(b, &first)
		_ = os.Remove(notePath)
	}
	s, changed := readStore()
	if s != nil && len(s.Profiles) > 0 {
		if first.Lang != "" && len(first.Lang) <= 8 && first.Lang != s.Lang {
			if !s.SetupDone {
				s.relocalize(s.Lang, first.Lang)
			}
			s.Lang, changed = first.Lang, true
		}
		setLang(uiFS, s.Lang)
		if !s.Launchers {
			s.Launchers = true
			for _, lp := range launcherProfiles() {
				if s.find(lp.ID) == nil {
					s.Profiles = append(s.Profiles, lp)
				}
			}
		}
		if s.upgradeLogos() || changed {
			_ = s.saveLocked()
		}
		return s
	}
	if s == nil {
		s = &Store{}
	}
	if len(first.Lang) <= 8 {
		s.Lang = first.Lang
	}
	setLang(uiFS, s.Lang)
	if first.Profiles == "empty" {
		s.Profiles = []Profile{myStatusProfile()}
		s.LastActive = "my-status"
	} else {
		s.Profiles = defaultProfiles()
		if first.Launchers == nil || *first.Launchers {
			s.Profiles = append(s.Profiles, launcherProfiles()...)
		}
		s.LastActive = "minecraft"
	}
	for i := range s.Profiles {
		s.Profiles[i] = localize(s.Profiles[i], s.Lang)
	}
	s.Launchers = true
	s.LogosV2 = true
	// Old app: %APPDATA%\DiscordStatusApp\settings.json (fields are capitalised).
	var old struct {
		AppId, Details, State, LargeImage, LargeText, SmallImage, SmallText string
		ActivityType                                                        int
		ShowTimer, ApplyOnStart                                             bool
		Button1Label, Button1Url, Button2Label, Button2Url                  string
	}
	if b, err := os.ReadFile(filepath.Join(dataDir(), "settings.json")); err == nil && json.Unmarshal(b, &old) == nil {
		s.AppID = strings.TrimSpace(old.AppId)
		if strings.TrimSpace(old.Details+old.State+old.LargeImage) != "" {
			p := Profile{ID: "previous", Name: "My old status", Icon: "legend", Type: old.ActivityType, Show: 0,
				Details: old.Details, State: old.State, LargeImage: old.LargeImage, LargeText: old.LargeText,
				SmallImage: old.SmallImage, SmallText: old.SmallText, Timer: old.ShowTimer,
				Button1: old.Button1Label, Button1URL: old.Button1Url, Button2: old.Button2Label, Button2URL: old.Button2Url}
			s.Profiles = append([]Profile{p}, s.Profiles...)
		}
		s.AutoApply = old.ApplyOnStart
	}
	return s
}

func myStatusProfile() Profile {
	return Profile{ID: "my-status", Name: "My status", Icon: "legend", Type: 0, Show: 2, LargeImage: "legend", Timer: true}
}

// localize puts a ready-made profile's words into a language when the profile
// is made. Words the person typed are never changed.
func localize(p Profile, lang string) Profile {
	t := func(s string) string { return trIn(lang, s) }
	p.Name, p.Details, p.State = t(p.Name), t(p.Details), t(p.State)
	p.LargeText, p.SmallText = t(p.LargeText), t(p.SmallText)
	p.Button1, p.Button2 = t(p.Button1), t(p.Button2)
	return p
}

// relocalize moves the ready-made profiles from one language to another while
// the first setup is still open, so picking a language there changes them too.
// A profile the person already edited is left as it is.
func (s *Store) relocalize(from, to string) {
	defs := map[string]Profile{"my-status": myStatusProfile()}
	for _, p := range append(defaultProfiles(), launcherProfiles()...) {
		defs[p.ID] = p
	}
	for i, p := range s.Profiles {
		d, ok := defs[p.ID]
		if !ok {
			continue
		}
		old := localize(d, from)
		if p.Name != old.Name || p.Details != old.Details || p.State != old.State || p.LargeText != old.LargeText ||
			p.SmallText != old.SmallText || p.Button1 != old.Button1 || p.Button2 != old.Button2 {
			continue
		}
		n := localize(d, to)
		p.Name, p.Details, p.State, p.LargeText, p.SmallText, p.Button1, p.Button2 = n.Name, n.Details, n.State, n.LargeText, n.SmallText, n.Button1, n.Button2
		s.Profiles[i] = p
	}
}

func (s *Store) save() error {
	storeMu.Lock()
	defer storeMu.Unlock()
	return s.saveLocked()
}

// saveLocked writes profiles.json; the caller holds storeMu.
func (s *Store) saveLocked() error {
	if err := os.MkdirAll(dataDir(), 0o755); err != nil {
		return err
	}
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	// Keep the last good save as a copy before replacing it.
	if old, err := readStoreFile(storePath()); err == nil && len(old.Profiles) > 0 {
		if raw, err := os.ReadFile(storePath()); err == nil && !bytes.Equal(raw, b) {
			_ = writeSafely(backupPath(), raw)
		}
	}
	return writeSafely(storePath(), b)
}

// writeSafely writes a new file, waits until it is really on the disk, and
// only then puts it in place of the old one.
func writeSafely(path string, b []byte) error {
	tmp := path + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func (s *Store) find(id string) *Profile {
	for i := range s.Profiles {
		if s.Profiles[i].ID == id {
			return &s.Profiles[i]
		}
	}
	return nil
}

var (
	reAppID = regexp.MustCompile(`^\d{17,20}$`)
	reKey   = regexp.MustCompile(`^[A-Za-z0-9_\-\.]+$`)
)

func (p *Profile) clientID(s *Store) string {
	if id := strings.TrimSpace(p.AppID); id != "" {
		return id
	}
	return strings.TrimSpace(s.AppID)
}

// Build turns a profile into Discord's activity, or returns plain-language problems.
func (p *Profile) Build(s *Store, start int64, withShow bool) (map[string]any, []string) {
	var probs []string
	if !reAppID.MatchString(p.clientID(s)) {
		probs = append(probs, "Add your Application ID first (a 17 to 20 digit number from the Discord Developer Portal).")
	}
	a := map[string]any{}
	switch p.Type {
	case 2, 3, 5:
		a["type"] = p.Type
	}
	text(a, "details", p.Details, "Description", &probs)
	text(a, "state", p.State, "Second line", &probs)
	if _, ok := a["details"]; ok {
		link(a, "details_url", p.DetailsURL, "Description link", &probs)
	}
	if _, ok := a["state"]; ok {
		link(a, "state_url", p.StateURL, "Second line link", &probs)
	}
	if withShow && (p.Show == 1 || p.Show == 2) {
		a["status_display_type"] = p.Show
	}
	if p.Timer && start > 0 {
		switch p.TimerMode {
		case "clock":
			now := time.Now()
			mid := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
			a["timestamps"] = map[string]any{"start": mid.Unix()}
		case "end":
			if end, ok := endTime(p.TimerEnd, time.Now()); ok {
				a["timestamps"] = map[string]any{"end": end.Unix()}
			} else {
				probs = append(probs, "Type the countdown time as hours and minutes, like 21:30.")
			}
		default:
			a["timestamps"] = map[string]any{"start": start}
		}
	}
	if p.PartySize > 0 || p.PartyMax > 0 {
		switch {
		case p.PartySize < 1 || p.PartyMax < p.PartySize || p.PartyMax > 999:
			probs = append(probs, "Party size needs two numbers, like 2 of 4, with the first one no bigger than the second.")
		case p.State == "":
			probs = append(probs, "Discord shows the party size after the second line, so type a second line too.")
		default:
			a["party"] = map[string]any{"id": "legend-" + p.ID, "size": []int{p.PartySize, p.PartyMax}}
		}
	}
	as := map[string]any{}
	image(as, "large_image", p.LargeImage, "Big picture", &probs)
	image(as, "small_image", p.SmallImage, "Small picture", &probs)
	if _, ok := as["large_image"]; ok {
		text(as, "large_text", p.LargeText, "Big picture hover text", &probs)
		link(as, "large_url", p.LargeURL, "Big picture link", &probs)
	}
	if _, ok := as["small_image"]; ok {
		text(as, "small_text", p.SmallText, "Small picture hover text", &probs)
		if _, big := as["large_image"]; !big {
			probs = append(probs, "Discord only shows the small picture when there's also a big picture.")
		}
	}
	if len(as) > 0 {
		a["assets"] = as
	}
	var bs []any
	button(&bs, p.Button1, p.Button1URL, "Button 1", &probs)
	button(&bs, p.Button2, p.Button2URL, "Button 2", &probs)
	if len(bs) > 0 {
		a["buttons"] = bs
	}
	_, d := a["details"]
	_, st := a["state"]
	_, im := a["assets"]
	if !d && !st && !im {
		probs = append(probs, "Type a description or add a picture first.")
	}
	if p.Show == 2 && !d {
		probs = append(probs, "You chose to show the description in the member list, so type a description.")
	}
	if p.Show == 1 && !st {
		probs = append(probs, "You chose to show the second line in the member list, so type a second line.")
	}
	return a, probs
}

func text(m map[string]any, key, v, name string, probs *[]string) {
	v = strings.TrimSpace(v)
	switch n := len([]rune(v)); {
	case n == 0:
	case n < 2:
		*probs = append(*probs, fmt.Sprintf("%s needs at least 2 characters.", name))
	case n > 128:
		*probs = append(*probs, fmt.Sprintf("%s can be at most 128 characters (it has %d).", name, n))
	default:
		m[key] = v
	}
}

func isURL(v string) bool {
	l := strings.ToLower(v)
	return strings.HasPrefix(l, "https://") || strings.HasPrefix(l, "http://")
}

func image(m map[string]any, key, v, name string, probs *[]string) {
	v = strings.TrimSpace(v)
	switch {
	case v == "":
	case len(v) > 256:
		*probs = append(*probs, fmt.Sprintf("%s: the link is too long (Discord allows 256 characters).", name))
	case isURL(v):
		if !strings.HasPrefix(strings.ToLower(v), "https://") {
			*probs = append(*probs, fmt.Sprintf("%s: the link must start with https://", name))
		} else {
			m[key] = v
		}
	case reKey.MatchString(v):
		m[key] = strings.ToLower(v)
	default:
		*probs = append(*probs, fmt.Sprintf("%s: use a picture name from Art Assets, or a link starting with https://", name))
	}
}

// link adds an optional https link that makes text or a picture clickable on Discord.
func link(m map[string]any, key, v, name string, probs *[]string) {
	v = strings.TrimSpace(v)
	if v == "" {
		return
	}
	if !strings.HasPrefix(strings.ToLower(v), "https://") || len(v) > 256 {
		*probs = append(*probs, fmt.Sprintf("%s: the link must start with https:// and be under 256 characters.", name))
		return
	}
	m[key] = v
}

func button(list *[]any, label, url, name string, probs *[]string) {
	label, url = strings.TrimSpace(label), strings.TrimSpace(url)
	if label == "" && url == "" {
		return
	}
	if n := len([]rune(label)); n == 0 || n > 32 {
		*probs = append(*probs, fmt.Sprintf("%s: the text needs 1 to 32 characters.", name))
		return
	}
	if !strings.HasPrefix(strings.ToLower(url), "https://") || len(url) > 512 {
		*probs = append(*probs, fmt.Sprintf("%s: the link must start with https://", name))
		return
	}
	*list = append(*list, map[string]any{"label": label, "url": url})
}

// endTime reads "HH:MM" as the next time that clock time comes round.
func endTime(v string, now time.Time) (time.Time, bool) {
	var hh, mm int
	if n, _ := fmt.Sscanf(strings.TrimSpace(v), "%d:%d", &hh, &mm); n != 2 || hh < 0 || hh > 23 || mm < 0 || mm > 59 {
		return time.Time{}, false
	}
	t := time.Date(now.Year(), now.Month(), now.Day(), hh, mm, 0, 0, now.Location())
	if !t.After(now) {
		t = t.Add(24 * time.Hour)
	}
	return t, true
}
