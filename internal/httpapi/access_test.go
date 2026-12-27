package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/Question406/questcounter/internal/testkit"
)

func TestLoopbackAccess(t *testing.T) {
	h := Protect("", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for _, tc := range []struct {
		name, host, remote, origin string
		status                     int
	}{
		{"ipv4", "localhost:9000", "127.0.0.1:4200", "http://localhost:9000", 204},
		{"ipv6", "[::1]:9000", "[::1]:4200", "", 204},
		{"untrusted host", "example.com:9000", "127.0.0.1:4200", "", 403},
		{"remote client", "localhost:9000", "192.0.2.1:4200", "", 403},
		{"foreign origin", "localhost:9000", "127.0.0.1:4200", "http://example.com:9000", 403},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest("GET", "http://"+tc.host+"/api/health", nil)
			req.RemoteAddr = tc.remote
			req.Header.Set("Origin", tc.origin)
			w := httptest.NewRecorder()
			h.ServeHTTP(w, req)
			if w.Code != tc.status || w.Header().Get("Cache-Control") != "no-store" {
				t.Errorf("status %d, headers %v", w.Code, w.Header())
			}
		})
	}
}

func TestJSONResponseStopsAfterDisconnect(t *testing.T) {
	w := &testkit.DisconnectedWriter{ResponseRecorder: httptest.NewRecorder()}
	Respond(w, http.StatusCreated, map[string]bool{"created": true})
	testkit.Want(t, w.Code, http.StatusCreated)
	testkit.Want(t, w.Writes, 1)
}
