//go:build !windows

package main

import (
	"errors"
	"fmt"
)

var windowDone <-chan struct{}

func showMessage(title, text string) { fmt.Println(title + ": " + text) }
func acquireSingleInstance() bool    { return true }
func openAppWindow(url string) (int, string, error) {
	return 0, "", errors.New("no window on this system: " + url)
}

func openLink(u string) error { fmt.Println("open:", u); return nil }

func openFolder(dir string) error { fmt.Println("folder:", dir); return nil }
