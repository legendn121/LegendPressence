package main

import "testing"

func TestServerFromLog(t *testing.T) {
	cases := map[string]string{
		"[11:45:44] [x/INFO]: Connecting to Essential Connection Manager...\n[11:46:05] [Render thread/INFO]: Connecting to play.oplegends.com, 25565\n": "play.oplegends.com",
		"[1] Connecting to play.a.com, 25565\n[2] Starting integrated minecraft server version 1.21.11\n":                                                "Singleplayer",
		"[2] Starting integrated minecraft server version 1.21.11\n[3] Connecting to MC.Hypixel.net, 25565\n":                                            "mc.hypixel.net",
		"[3] Connecting to 192.168.1.5, 25565\n": "a server",
		"[3] nothing here\n":                     "",
	}
	for in, want := range cases {
		if got := serverFromLog(in); got != want {
			t.Errorf("%q: got %q want %q", in, got, want)
		}
	}
	p := fill(Profile{State: "Minecraft {version}", ShowServer: true}, &prismGame{Server: "play.oplegends.com"})
	if p.State != "On play.oplegends.com" {
		t.Errorf("fill: %q", p.State)
	}
}
