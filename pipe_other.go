//go:build !windows

package main

import (
	"errors"
	"io"
	"net"
	"os"
	"path/filepath"
	"strconv"
)

func dialPipe() (io.ReadWriteCloser, error) {
	dir := os.Getenv("XDG_RUNTIME_DIR")
	if dir == "" {
		dir = os.TempDir()
	}
	for i := 0; i < 10; i++ {
		if c, err := net.Dial("unix", filepath.Join(dir, "discord-ipc-"+strconv.Itoa(i))); err == nil {
			return c, nil
		}
	}
	return nil, errors.New("no Discord pipe")
}
