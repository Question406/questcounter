package observe

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/testkit"
)

func TestMonitor(t *testing.T) {
	m := new(Monitor)
	h := m.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(409); w.(http.Flusher).Flush() }))
	req := httptest.NewRequest("GET", "/private?token=none", nil)
	req.Header.Set("X-Request-ID", "untrusted")
	out := httptest.NewRecorder()
	h.ServeHTTP(out, req)
	if id := out.Header().Get("X-Request-ID"); id == "" || id == "untrusted" || !out.Flushed {
		t.Fatal("request ID or streaming lost")
	}
	db := testkit.Fresh(t)
	token := "a-dedicated-admin-credential"
	fetch := func(path, auth string, profiles bool, code int) string {
		r := httptest.NewRequest("GET", path, nil)
		r.Header.Set("Authorization", "Bearer "+auth)
		w := httptest.NewRecorder()
		m.Admin(db, token, profiles).ServeHTTP(w, r)
		if w.Code != code {
			t.Fatalf("%s: %d", path, w.Code)
		}
		return w.Body.String()
	}
	fetch("/metrics", "board", false, 401)
	fetch("/debug/pprof/", "board", true, 401)
	fetch("/debug/pprof/", token, false, 404)
	fetch("/debug/pprof/", token, true, 200)
	body := fetch("/metrics", token, false, 200)
	for _, line := range []string{`requests_total{status="4xx"} 1`, `seconds_bucket{le="+Inf"} 1`, "sqlite_up 1", "delivery_retries_pending 0"} {
		if !strings.Contains(body, line) {
			t.Fatal(line)
		}
	}
	if strings.Contains(body, "private") {
		t.Fatal("sensitive label")
	}
	disconnected := &testkit.DisconnectedWriter{ResponseRecorder: httptest.NewRecorder()}
	m.metrics(disconnected, httptest.NewRequest(http.MethodGet, "/metrics", nil), db)
	testkit.Want(t, disconnected.Writes, 1)
	testkit.Must(t, db.Close())
	if !strings.Contains(fetch("/metrics", token, false, 200), "sqlite_up 0") {
		t.Fatal("missing database outage")
	}
}
