package reminders

import (
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/storage"
)

type failingCloseBody struct {
	*strings.Reader
	closed bool
}

func (b *failingCloseBody) Close() error {
	b.closed = true
	return errors.New("close failed")
}

type hookTransport func(*http.Request) (*http.Response, error)

func (fn hookTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	return fn(r)
}

func TestCloseFailurePreservesWebhookStatus(t *testing.T) {
	original := hookClient
	t.Cleanup(func() { hookClient = original })
	for _, tc := range []struct {
		code int
		ok   bool
		want string
	}{
		{http.StatusAccepted, true, "HTTP 202"},
		{http.StatusServiceUnavailable, false, "HTTP 503"},
	} {
		body := &failingCloseBody{Reader: strings.NewReader("")}
		hookClient = &http.Client{Transport: hookTransport(func(req *http.Request) (*http.Response, error) {
			if err := req.Body.Close(); err != nil {
				return nil, err
			}
			return &http.Response{StatusCode: tc.code, Body: body}, nil
		})}
		ok, msg := send(t.Context(), true, storage.Row{"target": "http://127.0.0.1/hook"})
		if !body.closed || ok != tc.ok || msg != tc.want {
			t.Fatalf("status %d: closed=%v, result=(%v, %q)", tc.code, body.closed, ok, msg)
		}
	}
}
