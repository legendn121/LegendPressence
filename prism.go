package main

import (
	"bufio"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Pictures used by the built-in profiles. They are public links, so they work
// without uploading anything to the Discord Developer Portal.
const (
	wm            = "https://upload.wikimedia.org/wikipedia/commons/thumb/"
	logoMinecraft = wm + "d/d8/Minecraft_cube.svg/960px-Minecraft_cube.svg.png"
	logoSteam     = wm + "8/83/Steam_icon_logo.svg/960px-Steam_icon_logo.svg.png"
	logoSpotify   = wm + "8/84/Spotify_icon.svg/960px-Spotify_icon.svg.png"
	logoYouTube   = wm + "6/62/YouTube_social_white_square_%282024%29.svg/960px-YouTube_social_white_square_%282024%29.svg.png"
	oldYouTube    = wm + "0/09/YouTube_full-color_icon_%282017%29.svg/960px-YouTube_full-color_icon_%282017%29.svg.png"
	logoTikTok    = wm + "7/7f/TikTok_Logo.svg/960px-TikTok_Logo.svg.png"
	logoVSCode    = wm + "9/9a/Visual_Studio_Code_1.35_icon.svg/960px-Visual_Studio_Code_1.35_icon.svg.png"
	logoPrism     = "https://avatars.githubusercontent.com/PrismLauncher?s=512"
	logoModrinth  = "https://avatars.githubusercontent.com/modrinth?s=512"
	prismIcons    = "raw.githubusercontent.com/PrismLauncher/PrismLauncher/develop/launcher/resources/multimc/scalable/instances/"
)

func padded(u string) string {
	return "https://wsrv.nl/?url=" + u + "&w=512&h=512&fit=contain&output=png"
}

var logoCurseForge = padded(prismIcons + "flame.svg")

// The icons that come with Prism Launcher. A custom icon lives only on this PC,
// so Discord can't load it; those fall back to the Prism Launcher logo.
var prismBuiltin = map[string]bool{}

func init() {
	for _, k := range strings.Fields("grass dirt stone planks brick diamond gold iron tnt creeper squarecreeper steve herobrine enderman skeleton chicken fox bee enderpearl netherstar flame gear magitech meat fabricmc quiltmc neoforged prismlauncher modrinth") {
		prismBuiltin[k] = true
	}
}

// prismGame is the Prism Launcher instance that is being played right now.
type prismGame struct {
	Instance string `json:"instance"`
	Version  string `json:"version"`
	Loader   string `json:"loader"`
	Pack     string `json:"pack"`
	Icon     string `json:"icon"`   // https link Discord can load
	Since    int64  `json:"since"`  // unix seconds the game was started
	Server   string `json:"server"` // "Singleplayer", a server address, or "" if not in a world yet
	key      string
}

// prismDirs returns Prism's data folder and its instances folder.
func prismDirs() (string, string) {
	base, _ := os.UserConfigDir() // %APPDATA% on Windows
	data := filepath.Join(base, "PrismLauncher")
	inst := filepath.Join(data, "instances")
	if f, err := os.Open(filepath.Join(data, "prismlauncher.cfg")); err == nil {
		defer f.Close()
		sc := bufio.NewScanner(f)
		for sc.Scan() {
			if v, ok := strings.CutPrefix(sc.Text(), "InstanceDir="); ok && strings.TrimSpace(v) != "" {
				v = strings.TrimSpace(v)
				if filepath.IsAbs(v) {
					inst = v
				} else {
					inst = filepath.Join(data, v)
				}
			}
		}
	}
	return data, inst
}

func readCfg(path string) map[string]string {
	m := map[string]string{}
	b, err := os.ReadFile(path)
	if err != nil {
		return m
	}
	for _, line := range strings.Split(string(b), "\n") {
		if k, v, ok := strings.Cut(strings.TrimRight(line, "\r"), "="); ok {
			m[k] = v
		}
	}
	return m
}

var reSlug = regexp.MustCompile(`^[a-zA-Z0-9_.-]{1,64}$`)

// detectPrismGame finds the instance that is running: Prism and Java are both
// open, and the instance launched most recently has written a game log since
// it started. Returns nil when no game is running.
func detectPrismGame(run map[string]bool) *prismGame {
	if !run["prismlauncher.exe"] || !(run["javaw.exe"] || run["java.exe"]) {
		return nil
	}
	_, dir := prismDirs()
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var best map[string]string
	var bestDir string
	var bestAt int64
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		cfg := readCfg(filepath.Join(dir, e.Name(), "instance.cfg"))
		at, _ := strconv.ParseInt(cfg["lastLaunchTime"], 10, 64)
		if at > bestAt {
			best, bestDir, bestAt = cfg, filepath.Join(dir, e.Name()), at
		}
	}
	if best == nil {
		return nil
	}
	since := bestAt / 1000
	// The game writes latest.log after it starts. If the newest launch is older
	// than its log, or there is no log, Java is probably something else.
	for _, sub := range []string{"minecraft", ".minecraft"} {
		if st, err := os.Stat(filepath.Join(bestDir, sub, "logs", "latest.log")); err == nil {
			if st.ModTime().Unix() < since-5 {
				return nil
			}
			g := &prismGame{Instance: strings.TrimSpace(best["name"]), Pack: strings.TrimSpace(best["ManagedPackName"]), Since: since}
			if g.Instance == "" {
				g.Instance = filepath.Base(bestDir)
			}
			g.Version, g.Loader = packInfo(filepath.Join(bestDir, "mmc-pack.json"))
			g.Icon = instanceIcon(strings.TrimSpace(best["iconKey"]))
			g.key = bestDir + "|" + strconv.FormatInt(bestAt, 10)
			g.Server = logServer(filepath.Join(bestDir, sub, "logs", "latest.log"))
			return g
		}
	}
	return nil
}

// logServer reads the end of latest.log and says where the player went last:
// "Singleplayer", a server address like play.example.com, or "" if unknown.
// Private addresses (see privateServer) become "a server" so they never end up
// on Discord.
func logServer(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	const tail = 512 << 10
	if st, err := f.Stat(); err == nil && st.Size() > tail {
		f.Seek(st.Size()-tail, 0)
	}
	b, _ := io.ReadAll(io.LimitReader(f, tail))
	return serverFromLog(string(b))
}

func serverFromLog(log string) string {
	server, at := "", -1
	for i := 0; ; {
		j := strings.Index(log[i:], "Connecting to ")
		if j < 0 {
			break
		}
		j += i
		line := log[j+len("Connecting to "):]
		if k := strings.IndexAny(line, "\r\n"); k >= 0 {
			line = line[:k]
		}
		host := strings.TrimSpace(line)
		if c := strings.Index(host, ","); c >= 0 {
			host = strings.TrimSpace(host[:c])
		}
		// Mods also log "Connecting to ..." for their own services; a server line has ", port".
		if strings.Contains(line, ",") && host != "" && !strings.ContainsAny(host, " '\"") {
			server, at = host, j
		}
		i = j + 1
	}
	if k := strings.LastIndex(log, "Starting integrated minecraft server"); k > at {
		return "Singleplayer"
	}
	if server == "" {
		return ""
	}
	server = strings.TrimRight(strings.ToLower(server), ".")
	if privateServer(server) {
		return "a server"
	}
	return server
}

// Names people use for a server at home. They lead straight to someone's own
// internet connection.
var homeServerNames = []string{
	"ddns.net", "ddnsking.com", "hopto.org", "zapto.org", "sytes.net", "servegame.com", "servebeer.com", "serveminecraft.net",
	"myftp.org", "myftp.biz", "myvnc.com", "redirectme.net", "bounceme.net", "3utilities.com", "gotdns.ch", "webhop.me", "onthewifi.com",
	"viewdns.net", "no-ip.org", "no-ip.biz", "no-ip.info", "noip.me", "duckdns.org", "dyndns.org", "dyndns.info", "dyndns.tv", "homeip.net",
	"dnsalias.com", "dynu.net", "dynu.com", "freeddns.org", "mooo.com", "chickenkiller.com", "us.to", "strangled.net", "ignorelist.com",
	"dynv6.net", "ddnss.de", "spdns.de", "spdns.org", "selfhost.eu", "myfritz.net", "synology.me", "myqnapcloud.com", "asuscomm.com",
	"tplinkdns.com", "sn.mynetname.net", "nip.io", "sslip.io",
	"local", "lan", "home", "internal", "localdomain", "home.arpa", "localhost", "ts.net",
}

// privateServer is true for an address that should not end up on your
// profile: a plain IP in any form, a PC on your own network, or a home server.
func privateServer(host string) bool {
	h := strings.Trim(host, "[]")
	if i := strings.IndexByte(h, '%'); i >= 0 { // fe80::1%12
		h = h[:i]
	}
	// Names always have a dot, and never end in a number.
	last := h[strings.LastIndexByte(h, '.')+1:]
	if h == "" || last == h || net.ParseIP(h) != nil || strings.ContainsRune(h, ':') || strings.Trim(last, "0123456789") == "" || strings.HasPrefix(last, "0x") {
		return true
	}
	for _, d := range homeServerNames {
		if h == d || strings.HasSuffix(h, "."+d) {
			return true
		}
	}
	return false
}

// serverLine is the text shown for the server, in the app's language:
// "On play.example.com", "On a server" or "Singleplayer".
func serverLine(s string) string {
	switch s {
	case "":
		return ""
	case "Singleplayer":
		return tr("Singleplayer")
	case "a server":
		return tr("On {0}", tr("a server"))
	}
	return tr("On {0}", s)
}

// packInfo reads the Minecraft version and mod loader from mmc-pack.json.
func packInfo(path string) (string, string) {
	var pack struct {
		Components []struct {
			UID     string `json:"uid"`
			Version string `json:"version"`
		} `json:"components"`
	}
	b, err := os.ReadFile(path)
	if err != nil || json.Unmarshal(b, &pack) != nil {
		return "", ""
	}
	ver, loader := "", ""
	for _, c := range pack.Components {
		switch c.UID {
		case "net.minecraft":
			ver = c.Version
		case "net.fabricmc.fabric-loader":
			loader = "Fabric"
		case "org.quiltmc.quilt-loader":
			loader = "Quilt"
		case "net.neoforged":
			loader = "NeoForge"
		case "net.minecraftforge":
			loader = "Forge"
		}
	}
	return ver, loader
}

var (
	iconMu    sync.Mutex
	iconCache = map[string]string{}
)

// instanceIcon turns Prism's icon key into a link Discord can load.
func instanceIcon(key string) string {
	if prismBuiltin[key] {
		return padded(prismIcons + key + ".svg")
	}
	if slug, ok := strings.CutPrefix(key, "modrinth_"); ok && reSlug.MatchString(slug) {
		if u := modrinthIcon(slug); u != "" {
			return u
		}
	}
	return logoPrism
}

// modrinthIcon asks Modrinth's public API for a modpack's icon. It only runs
// while an instance made from a Modrinth pack is open. The answer is kept, and
// the first time it is fetched in the background so nothing waits on it.
func modrinthIcon(slug string) string {
	iconMu.Lock()
	u, ok := iconCache[slug]
	if !ok {
		iconCache[slug] = ""
	}
	iconMu.Unlock()
	if !ok {
		go func() {
			u := ""
			req, _ := http.NewRequest("GET", "https://api.modrinth.com/v2/project/"+url.PathEscape(slug), nil)
			req.Header.Set("User-Agent", "legendn121/LegendPresence/"+appVersion+" (LegendN121121@gmail.com)")
			c := &http.Client{Timeout: 8 * time.Second}
			if res, err := c.Do(req); err == nil {
				var p struct {
					IconURL string `json:"icon_url"`
				}
				if res.StatusCode == 200 && json.NewDecoder(res.Body).Decode(&p) == nil {
					if pu, err := url.Parse(p.IconURL); err == nil && pu.Scheme == "https" && pu.Host == "cdn.modrinth.com" {
						u = padded("cdn.modrinth.com" + pu.EscapedPath())
					}
				}
				res.Body.Close()
			}
			iconMu.Lock()
			iconCache[slug] = u
			iconMu.Unlock()
		}()
	}
	return u
}

// fill puts the running game into a profile's text: {instance}, {version},
// {loader} and {pack}, and "prism:icon" becomes the instance's icon.
func fill(p Profile, g *prismGame) Profile {
	if g == nil {
		g = &prismGame{Instance: "Minecraft", Icon: logoPrism}
	}
	if p.ShowServer && g.Server != "" {
		p.State = serverLine(g.Server)
	}
	if p.ServerBtn && g.Server != "" && g.Server != "Singleplayer" && g.Server != "a server" {
		label, link := clip(tr("Server: {0}", g.Server), 32), "https://mcsrvstat.us/server/"+url.PathEscape(g.Server)
		if strings.TrimSpace(p.Button1) == "" {
			p.Button1, p.Button1URL = label, link
		} else if strings.TrimSpace(p.Button2) == "" {
			p.Button2, p.Button2URL = label, link
		}
	}
	r := strings.NewReplacer("{instance}", g.Instance, "{version}", g.Version, "{loader}", g.Loader, "{pack}", g.Pack, "{server}", g.Server)
	tidy := func(s string) string {
		if !strings.Contains(s, "{") {
			return s
		}
		s = r.Replace(s)
		return strings.Join(strings.Fields(s), " ")
	}
	p.Details, p.State = tidy(p.Details), tidy(p.State)
	p.LargeText, p.SmallText = tidy(p.LargeText), tidy(p.SmallText)
	if strings.EqualFold(strings.TrimSpace(p.LargeImage), "prism:icon") {
		p.LargeImage = g.Icon
	}
	if strings.EqualFold(strings.TrimSpace(p.SmallImage), "prism:icon") {
		p.SmallImage = g.Icon
	}
	return p
}

// prismGameProfile shows the instance you are playing. It switches on by
// itself while a Prism instance is running.
func prismGameProfile() Profile {
	return Profile{ID: "prism-game", Name: "Prism instance", Icon: padded(prismIcons + "grass.svg"), Type: 0, Show: 2,
		Details: "{instance}", State: "Minecraft {version} {loader}", LargeImage: "prism:icon", LargeText: "{instance}",
		SmallImage: logoPrism, SmallText: "Prism Launcher", Timer: true, Launcher: "prism:game"}
}

// dropSongProfiles cleans up after a test build that could follow Spotify: its
// ready-made profile goes away, and other profiles lose the links to it.
func (s *Store) dropSongProfiles() bool {
	changed := false
	keep := s.Profiles[:0]
	for _, p := range s.Profiles {
		if p.ID == "spotify-song" {
			changed = true
			continue
		}
		if p.Launcher == "spotify:song" {
			p.Launcher, changed = "", true
		}
		if p.LargeImage == "spotify:cover" {
			p.LargeImage, changed = logoSpotify, true
		}
		if strings.HasPrefix(p.Button1URL, "spotify:") {
			p.Button1, p.Button1URL, changed = "", "", true
		}
		if strings.HasPrefix(p.Button2URL, "spotify:") {
			p.Button2, p.Button2URL, changed = "", "", true
		}
		if strings.HasPrefix(p.DetailsURL, "spotify:") {
			p.DetailsURL, changed = "", true
		}
		keep = append(keep, p)
	}
	s.Profiles = keep
	return changed
}

// upgradeLogos swaps the old built-in pictures for the logo library, once.
// Only profiles that still use the old default picture are changed.
func (s *Store) upgradeLogos() bool {
	changed := s.dropSongProfiles()
	// Discord crops pictures to a square, so the wide YouTube logo became the square one.
	for i := range s.Profiles {
		p := &s.Profiles[i]
		for _, f := range []*string{&p.LargeImage, &p.SmallImage, &p.Icon} {
			if *f == oldYouTube {
				*f, changed = logoYouTube, true
			}
			if n := steamLogo(*f); n != "" {
				*f, changed = n, true
			}
		}
	}
	if s.LogosV2 {
		return changed
	}
	s.LogosV2 = true
	swap := map[string][2]string{ // id: old picture, new picture
		"minecraft":  {"minecraft", logoMinecraft},
		"gaming":     {"gaming", logoSteam},
		"music":      {"music", logoSpotify},
		"watching":   {"watching", logoYouTube},
		"live":       {"live", logoTikTok},
		"coding":     {"coding", logoVSCode},
		"prism":      {"https://github.com/PrismLauncher.png", logoPrism},
		"modrinth":   {"https://github.com/modrinth.png", logoModrinth},
		"curseforge": {"https://www.curseforge.com/favicon.png", logoCurseForge},
	}
	hasLaunchers := false
	for i := range s.Profiles {
		p := &s.Profiles[i]
		if p.Launcher != "" {
			hasLaunchers = true
		}
		if w, ok := swap[p.ID]; ok && strings.EqualFold(strings.TrimSpace(p.LargeImage), w[0]) {
			p.LargeImage = w[1]
			if p.Icon == "" || p.Icon == "minecraft" || p.Icon == w[0] {
				p.Icon = w[1]
			}
		}
	}
	if hasLaunchers && s.find("prism-game") == nil {
		s.Profiles = append(s.Profiles, prismGameProfile())
	}
	return true
}

// Steam pictures used to be the store banner; now they are the game's own logo.
var steamHeader = regexp.MustCompile(`^https://wsrv\.nl/\?url=cdn\.cloudflare\.steamstatic\.com/steam/apps/(\d+)/header\.jpg&w=512&h=512&fit=contain&output=png$`)

func steamLogo(u string) string {
	m := steamHeader.FindStringSubmatch(u)
	if m == nil {
		return ""
	}
	switch m[1] {
	case "2357570":
		return "https://upload.wikimedia.org/wikipedia/commons/f/f6/Overwatch_Light_player_icon.webp"
	case "391540":
		return "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Undertale_red_soul.svg/960px-Undertale_red_soul.svg.png"
	}
	extra := map[string]string{
		"730": "&cx=448&cy=0&cw=191&ch=132&precrop", "570": "&cx=0&cy=0&cw=123&ch=123&precrop",
		"1085660": "&cx=505&cy=0&cw=135&ch=66&precrop", "1966720": "&filt=negate",
		"534380": "&filt=negate", "292030": "&filt=negate",
	}[m[1]]
	return "https://wsrv.nl/?url=cdn.cloudflare.steamstatic.com/steam/apps/" + m[1] + "/logo.png&trim=10" + extra + "&w=512&h=512&fit=contain&output=png"
}

func clip(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n-1]) + "…"
}
