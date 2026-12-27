// Package observe provides per-server request metrics and protected diagnostics.
package observe

import (
	"crypto/rand"
	"log/slog"
	"net/http"
	"sync"
	"time"
)

var limits = [...]time.Duration{10 * time.Millisecond, 50 * time.Millisecond, 100 * time.Millisecond, 500 * time.Millisecond, time.Second, 5 * time.Second}

type totals struct {
	Classes  [6]uint64
	Buckets  [len(limits)]uint64
	Count    uint64
	Duration time.Duration
}

// Monitor aggregates fixed-size counters. It never stores user-supplied paths.
type Monitor struct {
	mu     sync.Mutex
	totals totals
}

type response struct {
	http.ResponseWriter
	status int
}

func (w *response) Unwrap() http.ResponseWriter { return w.ResponseWriter }
func (w *response) WriteHeader(n int) {
	if w.status != 0 {
		return
	}
	w.status = n
	w.ResponseWriter.WriteHeader(n)
}
func (w *response) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.WriteHeader(200)
	}
	return w.ResponseWriter.Write(b)
}
func (w *response) Flush() {
	if w.status == 0 {
		w.WriteHeader(200)
	}
	_ = http.NewResponseController(w.ResponseWriter).Flush()
}

func (m *Monitor) record(code int, d time.Duration) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.totals.Count++
	m.totals.Classes[min(code/100, 5)]++
	m.totals.Duration += d
	for i, limit := range limits {
		if d <= limit {
			m.totals.Buckets[i]++
		}
	}
}

// Wrap preserves flushing for SSE and correlates errors with a server-issued ID.
func (m *Monitor) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		id := rand.Text()
		w.Header().Set("X-Request-ID", id)
		out := &response{ResponseWriter: w}
		next.ServeHTTP(out, r)
		if out.status == 0 {
			out.status = http.StatusOK
		}
		d := time.Since(start)
		m.record(out.status, d)
		level := slog.LevelDebug
		if out.status >= 400 {
			level = slog.LevelWarn
		}
		if out.status >= 500 {
			level = slog.LevelError
		}
		slog.Log(r.Context(), level, "http request", "request_id", id, "method", r.Method, "route", r.Pattern, "status", out.status, "duration", d)
	})
}
