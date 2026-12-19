//go:build !windows

package main

import (
	"os"
	"strings"
)

// Demo: DSTATUS_FAKE_RUNNING="prismlauncher.exe" pretends that app is open.
func runningExes() map[string]bool {
	out := map[string]bool{}
	for _, n := range strings.Split(os.Getenv("DSTATUS_FAKE_RUNNING"), ",") {
		if n = strings.TrimSpace(strings.ToLower(n)); n != "" {
			out[n] = true
		}
	}
	return out
}
