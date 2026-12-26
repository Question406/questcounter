package httpapi

import (
	"io"
	"net/http"
	"sync"
	"time"
)

// Events broadcasts board changes to connected browsers. Its zero value is ready for use.
type Events struct {
	mu      sync.Mutex
	clients map[chan struct{}]bool
}

// Notify coalesces pending updates for slow readers.
func (s *Events) Notify() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for ch := range s.clients {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}

// ServeHTTP streams invalidations until the client disconnects.
func (s *Events) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	ch := make(chan struct{}, 1)
	s.mu.Lock()
	if s.clients == nil {
		s.clients = make(map[chan struct{}]bool)
	}
	s.clients[ch] = true
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.clients, ch); s.mu.Unlock() }()
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("X-Accel-Buffering", "no")
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	msg := "data: sync\n\n"
	for {
		if _, e := io.WriteString(w, msg); e != nil {
			return
		}
		w.(http.Flusher).Flush()
		select {
		case <-ch:
			msg = "data: sync\n\n"
		case <-ticker.C:
			msg = ": ping\n\n"
		case <-r.Context().Done():
			return
		}
	}
}
