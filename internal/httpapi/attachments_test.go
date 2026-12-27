package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestAttachmentBoundary(t *testing.T) {
	h := NewHandler(tracker.New(testkit.Fresh(t), tracker.Policy{}), "local-test", new(Events), nil)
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
	testkit.Want(t, request(path, "private", false).Code, 401)
	testkit.Want(t, request(path+"%2fabc", "data", true).Code, 422)
	testkit.Want(t, request(path, strings.Repeat("a", maxFile+1), true).Code, 413)
	for _, data := range []string{"<html>untrusted", "\x89PNG\r\n\x1a\n..."} {
		res := request(path, data, true)
		testkit.Want(t, res.Code, 201)
		var file storage.Row
		testkit.Must(t, json.Unmarshal(res.Body.Bytes(), &file))
		testkit.Want(t, request(file.Str("url"), "", false).Code, 401)
		get := request(file.Str("url"), "", true)
		testkit.Want(t, get.Body.String(), data)
		testkit.Want(t, strings.HasPrefix(get.Header().Get("Content-Disposition"), "inline"), data[0] != 60)

		req := httptest.NewRequest(http.MethodGet, file.Str("url"), nil)
		req.Header.Set("Authorization", "Bearer local-test")
		disconnected := &testkit.DisconnectedWriter{ResponseRecorder: httptest.NewRecorder()}
		h.ServeHTTP(disconnected, req)
		testkit.Want(t, disconnected.Writes, 1)
		testkit.Want(t, disconnected.Header().Get("Content-Disposition"), get.Header().Get("Content-Disposition"))
	}
}
