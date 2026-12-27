package tracker

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/storage"
)

func TestAttachmentBoundary(t *testing.T) {
	h := (&Server{db: fresh(t), token: "local-test"}).Handler()
	request := func(path, body string, auth bool) *httptest.ResponseRecorder {
		method := http.MethodPost
		if body == "" {
			method = http.MethodGet
		}
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("X-Tracker", "1")
		if auth {
			req.Header.Set("Authorization", "Bearer local-test")
		}
		req.Header.Set("Content-Type", "image/png")
		res := httptest.NewRecorder()
		h.ServeHTTP(res, req)
		return res
	}
	path := "/api/attachments?name=screen.png"
	want(t, request(path, "private", false).Code, 401)
	want(t, request(path+"%2fabc", "data", true).Code, 422)
	want(t, request(path, strings.Repeat("a", maxFile+1), true).Code, 413)
	for _, data := range []string{"<html>untrusted", "\x89PNG\r\n\x1a\n..."} {
		res := request(path, data, true)
		want(t, res.Code, 201)
		var file storage.Row
		must(t, json.Unmarshal(res.Body.Bytes(), &file))
		want(t, request(file.Str("url"), "", false).Code, 401)
		get := request(file.Str("url"), "", true)
		want(t, get.Body.String(), data)
		want(t, strings.HasPrefix(get.Header().Get("Content-Disposition"), "inline"), data[0] != 60)
	}
}
