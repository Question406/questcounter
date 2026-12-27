package observe

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/pprof"
	"time"
)

// Admin is served only on a separate loopback listener. Board credentials
// and browser sessions confer no access to profiles or metrics.
func (m *Monitor) Admin(db *sql.DB, token string, profiles bool) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /metrics", func(w http.ResponseWriter, r *http.Request) { m.metrics(w, r, db) })
	if profiles {
		mux.HandleFunc("GET /debug/pprof/", pprof.Index)
		mux.HandleFunc("GET /debug/pprof/profile", pprof.Profile)
		mux.HandleFunc("GET /debug/pprof/trace", pprof.Trace)
		mux.HandleFunc("GET /debug/pprof/symbol", pprof.Symbol)
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if len(token) < 24 || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+token)) != 1 {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

func (m *Monitor) metrics(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	ctx, cancel := context.WithTimeout(r.Context(), time.Second)
	defer cancel()
	var pending, sending, sent, retrying int64
	err := db.QueryRowContext(ctx, `SELECT count(*) FILTER(WHERE status='pending'),
  count(*) FILTER(WHERE status='sending'),count(*) FILTER(WHERE status='sent'),
  count(*) FILTER(WHERE status='pending' AND attempts>0) FROM delivery`).Scan(&pending, &sending, &sent, &retrying)
	stats := db.Stats()
	m.mu.Lock()
	t := m.totals
	m.mu.Unlock()
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	body := fmt.Appendln(nil, "# TYPE questcounter_http_requests_total counter")
	for i := 1; i <= 5; i++ {
		body = fmt.Appendf(body, "questcounter_http_requests_total{status=\"%dxx\"} %d\n", i, t.Classes[i])
	}
	body = fmt.Appendln(body, "# TYPE questcounter_http_request_duration_seconds histogram")
	for i, limit := range limits {
		body = fmt.Appendf(body, "questcounter_http_request_duration_seconds_bucket{le=\"%g\"} %d\n", limit.Seconds(), t.Buckets[i])
	}
	body = fmt.Appendf(body, "questcounter_http_request_duration_seconds_bucket{le=\"+Inf\"} %d\nquestcounter_http_request_duration_seconds_count %d\nquestcounter_http_request_duration_seconds_sum %g\n", t.Count, t.Count, t.Duration.Seconds())
	body = fmt.Appendf(body, "# TYPE questcounter_sqlite_waits_total counter\nquestcounter_sqlite_waits_total %d\n# TYPE questcounter_sqlite_wait_seconds_total counter\nquestcounter_sqlite_wait_seconds_total %g\n", stats.WaitCount, stats.WaitDuration.Seconds())
	body = fmt.Appendln(body, "# TYPE questcounter_sqlite_up gauge")
	if err != nil {
		body = fmt.Appendln(body, "questcounter_sqlite_up 0")
	} else {
		body = fmt.Appendln(body, "questcounter_sqlite_up 1\n# TYPE questcounter_deliveries gauge")
		for _, v := range []struct {
			name  string
			value int64
		}{{"pending", pending}, {"sending", sending}, {"sent", sent}} {
			body = fmt.Appendf(body, "questcounter_deliveries{status=\"%s\"} %d\n", v.name, v.value)
		}
		body = fmt.Appendf(body, "# TYPE questcounter_delivery_retries_pending gauge\nquestcounter_delivery_retries_pending %d\n", retrying)
	}
	if _, writeErr := w.Write(body); writeErr != nil {
		slog.Debug("metrics write failed")
	}
}
