package tracker

import (
	"crypto/rand"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"unicode"

	"github.com/Question406/questcounter/internal/httpapi"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

const maxFile = 10 << 20

// Keep files inside the same backup and access boundary as their Markdown.
// Never interpret the supplied name as a filesystem path or trust its MIME.
func (s *Server) upload(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if name == "" || len(name) > 400 || strings.ContainsAny(name, "/\\") || strings.IndexFunc(name, unicode.IsControl) >= 0 {
		httpapi.Respond(w, 422, storage.Row{"error": "invalid_text"})
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxFile))
	if err != nil || len(data) == 0 {
		httpapi.Respond(w, 413, storage.Row{"error": "fileLimit"})
		return
	}
	media := "application/octet-stream"
	switch m := http.DetectContentType(data); m {
	case "image/png", "image/jpeg", "image/gif", "image/webp":
		media = m
	}
	id := rand.Text()
	result, err := transaction(s.db, func(q query) any {
		validation.Require(q.Number("SELECT coalesce(sum(length(data)),0) FROM attachment")+int64(len(data)) <= 512<<20, 413, "fileQuota")
		q.Run("INSERT INTO attachment VALUES(?,?,?,?,?)", id, name, media, data, storage.Now())
		return storage.Row{"url": "/api/attachments/" + id, "name": name, "image": strings.HasPrefix(media, "image/")}
	})
	if err != nil {
		failure(w, err)
		return
	}
	httpapi.Respond(w, http.StatusCreated, result)
}

func (s *Server) download(w http.ResponseWriter, r *http.Request) {
	result, err := transaction(s.db, func(q query) any {
		return q.One("SELECT name,media,data FROM attachment WHERE id=?", r.PathValue("id"))
	})
	if err != nil {
		failure(w, err)
		return
	}
	file := result.(storage.Row)
	data := file["data"].([]byte)
	mode := "attachment"
	if strings.HasPrefix(file.Str("media"), "image/") {
		mode = "inline"
	}
	w.Header().Set("Content-Type", file.Str("media"))
	w.Header().Set("Content-Disposition", mime.FormatMediaType(mode, map[string]string{"filename": file.Str("name")}))
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	w.Write(data)
}
