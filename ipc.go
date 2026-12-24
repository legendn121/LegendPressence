package main

// Discord Rich Presence over the Discord desktop app's local pipe.
// Same protocol as the C# version: 8-byte header (op, length) + JSON.

import (
	"crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"sync"
	"time"
)

const (
	opHandshake = 0
	opFrame     = 1
	opClose     = 2
	opPing      = 3
	opPong      = 4
)

type IPC struct {
	mu       sync.Mutex
	conn     io.ReadWriteCloser
	clientID string
	User     string
}

// connect opens discord-ipc-0..9, or a TCP fake for tests.
func dial() (io.ReadWriteCloser, error) {
	if addr := os.Getenv("DSTATUS_FAKE"); addr != "" {
		return net.DialTimeout("tcp", addr, 2*time.Second)
	}
	return dialPipe()
}

func (c *IPC) closeLocked() {
	if c.conn != nil {
		_ = c.conn.Close()
	}
	c.conn, c.clientID = nil, ""
}

func (c *IPC) Close() { c.mu.Lock(); c.closeLocked(); c.mu.Unlock() }

func (c *IPC) Connected() bool { c.mu.Lock(); defer c.mu.Unlock(); return c.conn != nil }

func (c *IPC) write(op int32, v any) error {
	body, _ := json.Marshal(v)
	buf := make([]byte, 8+len(body))
	binary.LittleEndian.PutUint32(buf[0:], uint32(op))
	binary.LittleEndian.PutUint32(buf[4:], uint32(len(body)))
	copy(buf[8:], body)
	_, err := c.conn.Write(buf)
	return err
}

type frame struct {
	op   int32
	body []byte
	err  error
}

func readFrame(r io.Reader) frame {
	var h [8]byte
	if _, err := io.ReadFull(r, h[:]); err != nil {
		return frame{err: err}
	}
	op := int32(binary.LittleEndian.Uint32(h[0:]))
	n := binary.LittleEndian.Uint32(h[4:])
	if n > 1<<20 {
		return frame{err: errors.New("unexpected reply from Discord")}
	}
	b := make([]byte, n)
	if _, err := io.ReadFull(r, b); err != nil {
		return frame{err: err}
	}
	return frame{op: op, body: b}
}

// reply waits up to 5 s for the answer with this nonce (or any answer if nonce is "").
func (c *IPC) reply(nonce string) (map[string]any, error) {
	for {
		ch := make(chan frame, 1)
		conn := c.conn
		go func() { ch <- readFrame(conn) }()
		var f frame
		select {
		case f = <-ch:
		case <-time.After(5 * time.Second):
			c.closeLocked()
			return nil, errors.New("Discord didn't answer in time")
		}
		if f.err != nil {
			c.closeLocked()
			return nil, errors.New("lost the connection to Discord")
		}
		if f.op == opPing {
			_ = c.write(opPong, json.RawMessage(f.body))
			continue
		}
		var m map[string]any
		_ = json.Unmarshal(f.body, &m)
		if f.op == opClose {
			c.closeLocked()
			return nil, fmt.Errorf("Discord closed the connection. Check the Application ID%s", discordSays(m))
		}
		if nonce == "" || m["nonce"] == nonce {
			return m, nil
		}
	}
}

func discordSays(m map[string]any) string {
	msg, _ := m["message"].(string)
	if d, ok := m["data"].(map[string]any); ok {
		if s, ok := d["message"].(string); ok {
			msg = s
		}
	}
	if msg == "" {
		return ""
	}
	return fmt.Sprintf(" (Discord says: %s)", msg)
}

func (c *IPC) connectLocked(clientID string) error {
	if c.conn != nil && c.clientID == clientID {
		return nil
	}
	c.closeLocked()
	conn, err := dial()
	if err != nil {
		return errors.New("Discord isn't open. Start the Discord desktop app and try again")
	}
	c.conn = conn
	if err := c.write(opHandshake, map[string]any{"v": 1, "client_id": clientID}); err != nil {
		c.closeLocked()
		return errors.New("couldn't talk to Discord")
	}
	m, err := c.reply("")
	if err != nil {
		return err
	}
	if m["evt"] != "READY" {
		c.closeLocked()
		return fmt.Errorf("Discord refused the connection. Check the Application ID%s", discordSays(m))
	}
	c.User = ""
	if d, ok := m["data"].(map[string]any); ok {
		if u, ok := d["user"].(map[string]any); ok {
			if s, ok := u["global_name"].(string); ok && s != "" {
				c.User = s
			} else if s, ok := u["username"].(string); ok {
				c.User = s
			}
		}
	}
	c.clientID = clientID
	return nil
}

// SetActivity sends the activity (nil clears it). It reconnects once if Discord restarted.
func (c *IPC) SetActivity(clientID string, activity map[string]any) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	var err error
	for try := 0; try < 2; try++ {
		if err = c.connectLocked(clientID); err != nil {
			continue
		}
		var a any = activity
		if activity == nil {
			a = nil
		}
		nonce := newNonce()
		if err = c.write(opFrame, map[string]any{"cmd": "SET_ACTIVITY", "nonce": nonce,
			"args": map[string]any{"pid": os.Getpid(), "activity": a}}); err != nil {
			c.closeLocked()
			err = errors.New("lost the connection to Discord")
			continue
		}
		var m map[string]any
		if m, err = c.reply(nonce); err != nil {
			continue
		}
		if m["evt"] == "ERROR" {
			return fmt.Errorf("Discord didn't accept that status%s", discordSays(m))
		}
		return nil
	}
	return err
}

func newNonce() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
