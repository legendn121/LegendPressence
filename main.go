package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

type instance struct {
	Port  int    `json:"port"`
	Token string `json:"token"`
}

func instancePath() string { return filepath.Join(dataDir(), "instance.json") }

func main() {
	port, dev, startup := 0, false, false
	token := ""
	for i := 1; i < len(os.Args); i++ {
		switch os.Args[i] {
		case "--port":
			if i+1 < len(os.Args) {
				i++
				port, _ = strconv.Atoi(os.Args[i])
			}
		case "--token":
			if i+1 < len(os.Args) {
				i++
				token = os.Args[i]
			}
		case "--dev":
			dev = true
		case "--startup":
			startup = true // started with Windows: no window, show the last status
		}
	}

	// Already running (maybe in the background, keeping a status up): open its window.
	if !acquireSingleInstance() {
		if startup {
			return
		}
		var in instance
		if b, err := os.ReadFile(instancePath()); err == nil && json.Unmarshal(b, &in) == nil && in.Port > 0 {
			if _, _, err := openAppWindow(fmt.Sprintf("http://127.0.0.1:%d/?t=%s", in.Port, in.Token)); err == nil {
				if windowDone != nil {
					<-windowDone // keep this window open until it's closed
				}
				return
			}
		}
		showMessage("Legend Presence", "Legend Presence is already open.")
		return
	}

	if token == "" {
		token = randomHex(16)
	}
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		showMessage("Legend Presence", "Could not start: "+err.Error())
		return
	}
	s := &Server{token: token, port: ln.Addr().(*net.TCPAddr).Port, store: loadStore(), quit: make(chan struct{}), keepAlive: dev || startup}
	_ = os.MkdirAll(dataDir(), 0o755)
	b, _ := json.Marshal(instance{Port: s.port, Token: token})
	_ = os.WriteFile(instancePath(), b, 0o600)
	defer os.Remove(instancePath())
	go func() { _ = http.Serve(ln, s.routes()) }()

	if (s.store.AutoApply || startup) && s.store.LastActive != "" {
		s.mu.Lock()
		if err := s.applyLocked(s.store.LastActive, false); err != nil {
			s.lastErr = err.Error()
		}
		s.mu.Unlock()
	}

	s.mu.Lock()
	s.startTrayLocked()
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.tray.Close()
		s.mu.Unlock()
	}()

	url := fmt.Sprintf("http://127.0.0.1:%d/?t=%s", s.port, token)
	if dev {
		fmt.Println(url)
	} else if !startup {
		if _, _, err := openAppWindow(url); err != nil {
			showMessage("Legend Presence", "Could not open a window ("+err.Error()+").\n\nOpen this address in a browser:\n"+url)
		}
		s.mu.Lock()
		s.lastPing, s.windowOn = time.Now(), true // give the window time to load
		s.mu.Unlock()
		if windowDone != nil {
			go func() {
				<-windowDone
				s.mu.Lock()
				defer s.mu.Unlock()
				if s.tray != nil && !s.store.TrayHinted {
					s.store.TrayHinted = true
					_ = s.store.save()
					s.tray.Notify(tr("Legend Presence is still running"), tr("It keeps your status up and switches it by itself. Right-click this icon to open it or quit."))
				}
			}()
		}
	}
	s.watch()
	s.mu.Lock()
	_ = s.clearLocked()
	s.mu.Unlock()
}
