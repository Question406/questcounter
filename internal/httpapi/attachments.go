package httpapi

import (
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"unicode"
)

const maxFile = 10 << 20

// Keep files inside the same backup and access boundary as their Markdown.
// Never interpret the supplied name as a filesystem path or trust its MIME.
func (s handler) upload(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if name == "" || len(name) > 400 || strings.ContainsAny(name, "/\\") || strings.IndexFunc(name, unicode.IsControl) >= 0 {
		Respond(w, 422, map[string]string{"error": "invalid_text"})
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxFile))
	if err != nil || len(data) == 0 {
		Respond(w, 413, map[string]string{"error": "fileLimit"})
		return
	}
	media := "application/octet-stream"
	switch m := http.DetectContentType(data); m {
	case "image/png", "image/jpeg", "image/gif", "image/webp":
		media = m
	}
	id, err := s.board.AddAttachment(r.Context(), name, media, data)
	if err != nil {
		failure(w, err)
		return
	}
	Respond(w, http.StatusCreated, map[string]any{"url": "/api/attachments/" + id, "name": name, "image": strings.HasPrefix(media, "image/")})
}

func (s handler) download(w http.ResponseWriter, r *http.Request) {
	file, err := s.board.Attachment(r.Context(), r.PathValue("id"))
	if err != nil {
		failure(w, err)
		return
	}
	mode := "attachment"
	if strings.HasPrefix(file.Media, "image/") {
		mode = "inline"
	}
	w.Header().Set("Content-Type", file.Media)
	w.Header().Set("Content-Disposition", mime.FormatMediaType(mode, map[string]string{"filename": file.Name}))
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	w.Header().Set("Content-Length", strconv.Itoa(len(file.Data)))
	if _, err := w.Write(file.Data); err != nil {
		slog.Debug("attachment write failed", "request_id", w.Header().Get("X-Request-ID"))
	}
}
