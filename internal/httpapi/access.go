// Package httpapi handles browser access, JSON responses and event streams.
package httpapi

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
)

// Respond writes an API result with its HTTP status.
func Respond(w http.ResponseWriter, code int, out any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	if err := json.NewEncoder(w).Encode(out); err != nil {
		slog.Debug("response write failed", "request_id", w.Header().Get("X-Request-ID"))
	}
}

// Loopback reports whether a host is local to this device.
func Loopback(host string) bool { return host == "localhost" || net.ParseIP(host).IsLoopback() }
func equal(a, b string) bool    { return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }

// Protect checks the host, request origin and optional board credential.
func Protect(token string, next http.Handler) http.Handler {
	session := rand.Text()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		if token == "" {
			host, _, _ := net.SplitHostPort(r.Host)
			remote, _, _ := net.SplitHostPort(r.RemoteAddr)
			// Only trust the server's actual listener. A direct socket client
			// can send a loopback Host without a port.
			_, unix := r.Context().Value(http.LocalAddrContextKey).(*net.UnixAddr)
			if unix && host == "" {
				host = r.Host
			}
			if !Loopback(host) || (!unix && !Loopback(remote)) {
				Respond(w, 403, map[string]string{"error": "host"})
				return
			}
		}
		if origin := r.Header.Get("Origin"); origin != "" {
			u, e := url.Parse(origin)
			if e != nil || u.Host != r.Host || (u.Scheme != "https" && u.Scheme != "http") {
				Respond(w, 403, map[string]string{"error": "origin"})
				return
			}
		}
		if r.Method != "GET" && r.Method != "HEAD" && r.Header.Get("X-Tracker") != "1" {
			Respond(w, 403, map[string]string{"error": "origin"})
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") && token != "" {
			cookie, e := r.Cookie("pt_session")
			valid := equal(r.Header.Get("Authorization"), "Bearer "+token)
			if !valid && (e != nil || !equal(cookie.Value, session)) {
				Respond(w, 401, map[string]string{"error": "auth"})
				return
			}
			if valid && r.URL.Path == "/api/session" {
				http.SetCookie(w, &http.Cookie{Name: "pt_session", Value: session, Path: "/api", HttpOnly: true, Secure: r.TLS != nil || strings.HasPrefix(r.Header.Get("Origin"), "https://"), SameSite: http.SameSiteStrictMode})
			}
		}
		next.ServeHTTP(w, r)
	})
}
