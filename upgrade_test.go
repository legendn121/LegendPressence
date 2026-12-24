package main

import "testing"

func TestDropSongProfiles(t *testing.T) {
	s := &Store{Profiles: []Profile{
		{ID: "spotify-song", Launcher: "spotify:song"},
		{ID: "mine", Launcher: "spotify:song", LargeImage: "spotify:cover", Button1: "Listen on Spotify", Button1URL: "spotify:song", Button2: "Site", Button2URL: "https://example.com"},
		{ID: "music", LargeImage: logoSpotify},
	}}
	if !s.dropSongProfiles() || len(s.Profiles) != 2 {
		t.Fatalf("got %+v", s.Profiles)
	}
	p := s.Profiles[0]
	if p.Launcher != "" || p.LargeImage != logoSpotify || p.Button1 != "" || p.Button1URL != "" || p.Button2 != "Site" {
		t.Errorf("not cleaned: %+v", p)
	}
	if s.dropSongProfiles() {
		t.Error("changed twice")
	}
}
