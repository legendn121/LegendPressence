//go:build windows

package main

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")

	pMessageBoxW = user32.NewProc("MessageBoxW")
	pCreateMutex = kernel32.NewProc("CreateMutexW")
)

func showMessage(title, text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString(title)
	pMessageBoxW.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x40)
}

func acquireSingleInstance() bool {
	name, _ := syscall.UTF16PtrFromString(`Local\LegendDiscordStatus`)
	h, _, e := pCreateMutex.Call(0, 0, uintptr(unsafe.Pointer(name)))
	if h == 0 {
		return true
	}
	if errno, ok := e.(syscall.Errno); ok && errno == 183 {
		return false
	}
	return true
}

// windowDone is closed when the app's own window is closed (nil for browser windows).
var windowDone <-chan struct{}

func openAppWindow(url string) (int, string, error) {
	pf, pf86, la := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LocalAppData")
	// 1) Its own window, using the WebView2 that comes with Windows.
	if la != "" {
		if done, err := nativeWindow("Legend Presence", filepath.Join(la, "DiscordStatusApp", "webview"), url, 1240, 820); err == nil {
			windowDone = done
			return os.Getpid(), "native", nil
		}
	}
	cands := []struct{ key, path string }{
		{"brave", la + `\BraveSoftware\Brave-Browser\Application\brave.exe`},
		{"brave", pf + `\BraveSoftware\Brave-Browser\Application\brave.exe`},
		{"edge", pf86 + `\Microsoft\Edge\Application\msedge.exe`},
		{"edge", pf + `\Microsoft\Edge\Application\msedge.exe`},
		{"chrome", pf + `\Google\Chrome\Application\chrome.exe`},
		{"chrome", la + `\Google\Chrome\Application\chrome.exe`},
	}
	base := la
	if base == "" {
		base = os.TempDir()
	}
	for _, c := range cands {
		if _, err := os.Stat(c.path); err != nil {
			continue
		}
		profile := filepath.Join(base, "DiscordStatusApp", "window-"+c.key)
		_ = os.MkdirAll(profile, 0o755)
		cmd := exec.Command(c.path, "--app="+url, "--user-data-dir="+profile, fmt.Sprintf("--window-size=%d,%d", 1180, 800),
			"--no-first-run", "--no-default-browser-check", "--disable-sync", "--disable-background-networking", "--disable-background-mode")
		if err := cmd.Start(); err != nil {
			continue
		}
		go cmd.Wait()
		return cmd.Process.Pid, c.key, nil
	}
	// 3) Last resort: the default browser.
	if err := exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start(); err == nil {
		return 0, "default", nil
	}
	return 0, "", errors.New("no window could be opened")
}

// openLink opens an https link in the default browser.
func openLink(u string) error {
	return exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
}

// openFolder shows a folder in File Explorer.
func openFolder(dir string) error { return exec.Command("explorer", dir).Start() }
