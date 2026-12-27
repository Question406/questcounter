package httpapi

import (
	"encoding/json"
	"net/http/httptest"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestOpenAPI(t *testing.T) {
	h := NewHandler(tracker.New(testkit.Fresh(t), tracker.Policy{}), "test", new(Events), nil)
	r := httptest.NewRequest("GET", "https://tracker.test/api/openapi.json", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 401 {
		t.Fatal("schema bypasses authentication")
	}
	var spec struct {
		Paths      map[string]map[string]struct{ Description string }
		Components struct {
			Schemas map[string]struct{ Properties map[string]any }
		}
	}
	testkit.Must(t, json.Unmarshal([]byte(requestAPI(t, h, "GET", "openapi.json", "", 200)), &spec))
	for name, fields := range command.Tools() {
		if spec.Paths["/api/call/"+name]["post"].Description != fields {
			t.Error(name)
		}
	}
	for _, key := range []string{"projectId", "expectedVersion", "rule", "tasks", "deliveryIds", "url"} {
		if spec.Components.Schemas["Input"].Properties[key] == nil {
			t.Error(key)
		}
	}
}
