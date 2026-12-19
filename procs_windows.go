package main

import (
	"strings"
	"syscall"
	"unsafe"
)

var (
	k32             = syscall.NewLazyDLL("kernel32.dll")
	pSnapshot       = k32.NewProc("CreateToolhelp32Snapshot")
	pProcess32First = k32.NewProc("Process32FirstW")
	pProcess32Next  = k32.NewProc("Process32NextW")
)

type processEntry32 struct {
	Size            uint32
	Usage           uint32
	ProcessID       uint32
	DefaultHeapID   uintptr
	ModuleID        uint32
	Threads         uint32
	ParentProcessID uint32
	PriClassBase    int32
	Flags           uint32
	ExeFile         [260]uint16
}

// runningExes returns the lower-case exe names of running programs.
func runningExes() map[string]bool {
	out := map[string]bool{}
	h, _, _ := pSnapshot.Call(2, 0) // TH32CS_SNAPPROCESS
	if h == uintptr(syscall.InvalidHandle) || h == 0 {
		return out
	}
	defer syscall.CloseHandle(syscall.Handle(h))
	var e processEntry32
	e.Size = uint32(unsafe.Sizeof(e))
	r, _, _ := pProcess32First.Call(h, uintptr(unsafe.Pointer(&e)))
	for r != 0 {
		out[strings.ToLower(syscall.UTF16ToString(e.ExeFile[:]))] = true
		r, _, _ = pProcess32Next.Call(h, uintptr(unsafe.Pointer(&e)))
	}
	return out
}
