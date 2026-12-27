package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/internal/validation"
)

type handler struct {
	board  *tracker.Service
	events *Events
}

func failure(w http.ResponseWriter, err error) {
	var f validation.Error
	if errors.As(err, &f) {
		Respond(w, f.Status, map[string]string{"error": f.Code})
		return
	}
	slog.Error("board request failed", "request_id", w.Header().Get("X-Request-ID"), "error_type", fmt.Sprintf("%T", err))
	Respond(w, 500, map[string]string{"error": "server"})
}

// NewHandler serves the API and optional site behind the same access policy.
func NewHandler(board *tracker.Service, token string, events *Events, site fs.FS) http.Handler {
	s := handler{board: board, events: events}
	mux := http.NewServeMux()
	mux.Handle("GET /api/events", events)
	mux.HandleFunc("GET /api/openapi.json", func(w http.ResponseWriter, r *http.Request) { Respond(w, http.StatusOK, OpenAPI()) })
	mux.HandleFunc("POST /api/attachments", s.upload)
	mux.HandleFunc("GET /api/attachments/{id}", s.download)
	mux.HandleFunc("POST /api/session", func(w http.ResponseWriter, r *http.Request) { Respond(w, http.StatusOK, map[string]bool{"ok": true}) })
	mux.HandleFunc("POST /api/call/{op}", s.call)
	mux.HandleFunc("GET /api/", s.read)
	if site != nil {
		mux.Handle("GET /", http.FileServerFS(site))
	}
	return Protect(token, mux)
}

func (s handler) call(w http.ResponseWriter, r *http.Request) {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
	dec.DisallowUnknownFields()
	var a command.Input
	if dec.Decode(&a) != nil || dec.Decode(new(any)) != io.EOF {
		Respond(w, http.StatusBadRequest, map[string]string{"error": "json"})
		return
	}
	op := r.PathValue("op")
	result, err := s.board.Call(r.Context(), op, a, r.Header.Get("X-Undo-Session"))
	if err != nil {
		failure(w, err)
		return
	}
	switch op {
	case "sync_draft", "preview_rule", "check_claim", "test_channel":
	default:
		s.events.Notify()
	}
	Respond(w, http.StatusOK, result)
}
