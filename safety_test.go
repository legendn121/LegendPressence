package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const mineJSON = `{"appId":"123456789012345678","profiles":[{"id":"mine","name":"My custom one","details":"x y"}],"launchersAdded":true,"logosV2":true}`

func damagedFiles(d string) int {
	m, _ := filepath.Glob(filepath.Join(d, "profiles.damaged-*.json"))
	return len(m)
}

// A crash can leave profiles.json cut short, full of zeros or gone. Your
// profiles have to survive that, also after the next save.
func TestDamagedProfiles(t *testing.T) {
	cases := map[string][]byte{
		"cut short":  []byte(mineJSON[:90]),
		"zeros":      make([]byte, 200),
		"empty":      {},
		"wrong type": []byte(strings.Replace(mineJSON, `"details":"x y"`, `"details":5`, 1)),
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			d := t.TempDir()
			t.Setenv("DSTATUS_DATA", d)
			if err := os.WriteFile(storePath(), []byte(mineJSON), 0o644); err != nil {
				t.Fatal(err)
			}
			s := loadStore()
			s.AutoApply = true
			if err := s.save(); err != nil { // the second save leaves a copy of the first
				t.Fatal(err)
			}
			if err := os.WriteFile(storePath(), body, 0o644); err != nil {
				t.Fatal(err)
			}
			s = loadStore()
			if s.find("mine") == nil || s.AppID != "123456789012345678" {
				t.Fatalf("lost: %d profiles, app %q", len(s.Profiles), s.AppID)
			}
			if err := s.save(); err != nil {
				t.Fatal(err)
			}
			if s = loadStore(); s.find("mine") == nil {
				t.Error("lost after the next save")
			}
			if damagedFiles(d) != 1 {
				t.Errorf("the damaged file should be kept once, found %d", damagedFiles(d))
			}
		})
	}
	t.Run("missing", func(t *testing.T) {
		d := t.TempDir()
		t.Setenv("DSTATUS_DATA", d)
		_ = os.WriteFile(backupPath(), []byte(mineJSON), 0o644)
		if loadStore().find("mine") == nil {
			t.Error("the copy was not used")
		}
	})
	t.Run("damaged with no copy", func(t *testing.T) {
		d := t.TempDir()
		t.Setenv("DSTATUS_DATA", d)
		_ = os.WriteFile(storePath(), cases["wrong type"], 0o644)
		if s := loadStore(); s.find("mine") == nil || s.AppID == "" {
			t.Error("one bad field threw everything away")
		}
		_ = os.WriteFile(storePath(), cases["cut short"], 0o644)
		_ = os.Remove(backupPath())
		_ = loadStore().save()
		if damagedFiles(d) == 0 {
			t.Error("the damaged file was thrown away")
		}
	})
	t.Run("first start", func(t *testing.T) {
		d := t.TempDir()
		t.Setenv("DSTATUS_DATA", d)
		if s := loadStore(); len(s.Profiles) < 5 || damagedFiles(d) != 0 {
			t.Errorf("a new install should get the ready-made profiles, got %d", len(s.Profiles))
		}
	})
}

func TestPrivateServers(t *testing.T) {
	for _, h := range []string{"192.168.1.5", "192.168.1.5.", "81.2.69.142", "3232235781", "0xc0a80105", "192.168.257", "localhost", "DESKTOP-ABC", "my-pc.local",
		"myhouse.ddns.net", "MyHouse.DuckDNS.org.", "[fe80::1%12]", "fe80::1", "::1", "box.tail1234.ts.net", "."} {
		if got := serverFromLog("[1] Connecting to " + h + ", 25565\n"); got != "a server" {
			t.Errorf("%s shows as %q", h, got)
		}
	}
	for in, want := range map[string]string{"mc.hypixel.net.": "mc.hypixel.net", "Play.CubeCraft.net": "play.cubecraft.net", "legend.aternos.me": "legend.aternos.me",
		"play.oplegends.com": "play.oplegends.com", "2b2t.org": "2b2t.org", "mc.1und1.de": "mc.1und1.de"} {
		if got := serverFromLog("[1] Connecting to " + in + ", 25565\n"); got != want {
			t.Errorf("%s: got %q want %q", in, got, want)
		}
	}
	p := fill(Profile{ShowServer: true, ServerBtn: true}, &prismGame{Server: serverFromLog("Connecting to myhouse.ddns.net, 25565\n")})
	if p.Button1 != "" || strings.Contains(p.State, "ddns") {
		t.Errorf("a home address got onto the profile: %+v", p)
	}
}
