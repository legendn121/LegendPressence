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
