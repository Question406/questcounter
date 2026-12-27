package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func requestAPI(t *testing.T, h http.Handler, method, path, body string, status int) string {
	t.Helper()
	r := httptest.NewRequest(method, "https://tracker.test/api/"+path, strings.NewReader(body))
	r.Header.Set("Authorization", "Bearer test")
	r.Header.Set("X-Tracker", "1")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	testkit.Want(t, w.Code, status)
	if !json.Valid(w.Body.Bytes()) {
		t.Fatal("invalid JSON response")
	}
	return w.Body.String()
}

func TestReadRoutes(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Writing"})
	testkit.Call(t, db, "create_project", command.Input{Name: "Other"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Summary"}}})
	claim := testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Assignee: new("Jo")})
	h := NewHandler(tracker.New(db, tracker.Policy{Paused: true}), "test", new(Events), nil)
	for _, tc := range []struct {
		path     string
		status   int
		contains string
	}{
		{"health/ready", 200, `"paused":true`},
		{"projects/1/board/", 200, `"title":"Summary"`},
		{"projects/1/dependencies", 200, `"edges":[]`},
		{"projects/1/tasks/1/history", 200, `"note":"claim_task"`},
		{"snapshot?project=1&task=1", 200, `"detail":`},
		{"projects/2/tasks/1", 404, `"error":"not_found"`},
		{"projects/9/board", 404, `"error":"not_found"`},
		{"projects/1/tasks", 404, `"error":"not_found"`},
		{"projects/1/knowledge?limit=0", 400, `"error":"id"`},
		{"weekly?project=0", 400, `"error":"id"`},
		{"snapshot?project=1&task=bad", 400, `"error":"id"`},
	} {
		t.Run(tc.path, func(t *testing.T) {
			data := requestAPI(t, h, http.MethodGet, tc.path, "", tc.status)
			if !strings.Contains(data, tc.contains) {
				t.Errorf("expected %s", tc.contains)
			}
			for _, key := range []string{"claimHash", "claimToken", claim.Str("claimToken")} {
				if strings.Contains(data, key) {
					t.Fatal("credential in read response")
				}
			}
		})
	}
}

func TestMalformedCommands(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Writing"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Summary"}}})
	h := NewHandler(tracker.New(db, tracker.Policy{}), "test", new(Events), nil)
	for _, tc := range []struct {
		op, body string
		status   int
		code     string
	}{
		{"create_project", `{"name":"Extra"} {}`, 400, "json"},
		{"create_project", `{"name":"Extra","localHooks":true}`, 400, "json"},
		{"unknown", `{}`, 404, "tool"},
		{"preview_rule", `{"taskId":1}`, 422, "rule"},
	} {
		t.Run(tc.op, func(t *testing.T) {
			data := requestAPI(t, h, http.MethodPost, "call/"+tc.op, tc.body, tc.status)
			var result struct{ Error string }
			testkit.Must(t, json.Unmarshal([]byte(data), &result))
			testkit.Want(t, result.Error, tc.code)
		})
	}
	testkit.Count(t, db, "SELECT count(*) FROM project", 1)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE status='TODO' AND version=1", 1)
}
