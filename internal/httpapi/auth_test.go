package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestAccess(t *testing.T) {
	db := testkit.Fresh(t)
	h := NewHandler(tracker.New(db, tracker.Policy{}), "test", new(Events), nil)
	for _, tc := range []struct {
		token, origin, header string
		code                  int
	}{{"", "", "1", 401}, {"test", "https://other", "1", 403}, {"test", "", "", 403}, {"test", "https://tracker.test", "1", 200}} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "https://tracker.test/api/call/create_project", strings.NewReader(`{"name":"personal"}`))
		r.Header.Set("X-Tracker", tc.header)
		r.Header.Set("Authorization", "Bearer "+tc.token)
		r.Header.Set("Origin", tc.origin)
		h.ServeHTTP(w, r)
		testkit.Want(t, w.Code, tc.code)
	}
	testkit.Count(t, db, "SELECT count(*) FROM project", 1)
}

func TestTokenCookie(t *testing.T) {
	db := testkit.Fresh(t)
	h := NewHandler(tracker.New(db, tracker.Policy{}), "test-only", new(Events), nil)
	r := httptest.NewRequest("POST", "https://tracker.test/api/session", nil)
	r.Header.Set("X-Tracker", "1")
	r.Header.Set("Authorization", "Bearer test-only")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	testkit.Want(t, w.Code, 200)
	cookies := w.Result().Cookies()
	testkit.Want(t, len(cookies), 1)
	c := cookies[0]
	testkit.Want(t, c.Secure && c.HttpOnly && c.SameSite == http.SameSiteStrictMode, true)
	r = httptest.NewRequest("GET", "https://tracker.test/api/projects", nil)
	r.AddCookie(c)
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	testkit.Want(t, w.Code, 200)
}
