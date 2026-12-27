package cli

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCompletionCatalog(t *testing.T) {
	for _, shell := range []string{"bash", "zsh", "fish"} {
		script, err := completion(shell)
		must(t, err)
		for name := range commands {
			if !strings.Contains(script, name) {
				t.Fatal(shell, name)
			}
		}
		if !strings.Contains(script, "claim_next_task") {
			t.Fatal("missing tools")
		}
	}
	if _, err := completion("bad"); err == nil {
		t.Fatal("unknown shell")
	}
}

func TestDoctorChecksReadinessWithoutFollowingRedirects(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" || r.URL.Path != "/api/health/ready" {
			t.Error("unexpected write or redirect")
		}
		if r.Header.Get("Authorization") != "Bearer private" {
			http.Redirect(w, r, "/other", 302)
			return
		}
		w.Write([]byte(`{"name":"QuestCounter","version":"1.2.3"}`))
	}))
	defer srv.Close()
	c := config{url: srv.URL, token: "private"}
	must(t, c.doctor())
	c.token = "wrong"
	if err := c.doctor(); err == nil || strings.Contains(err.Error(), "wrong") {
		t.Fatal("invalid credentials")
	}
}
