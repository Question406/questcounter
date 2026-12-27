package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestSharedDetailsKeepOriginalClaim(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Task details"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Review"}}})
	original := testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Assignee: new("Jo")})
	token := original.Str("claimToken")
	withOwner := func(owner string) http.Handler {
		return NewHandler(tracker.New(db, tracker.Policy{DefaultAssignee: "Jo", SharedDetailsOwner: owner}), "test", new(Events), nil)
	}
	handler := withOwner("")
	request := func(path, body string, code int) storage.Row {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "https://tracker.test/api/"+path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer test")
		r.Header.Set("X-Tracker", "1")
		handler.ServeHTTP(w, r)
		testkit.Want(t, w.Code, code)
		var out storage.Row
		testkit.Must(t, json.Unmarshal(w.Body.Bytes(), &out))
		return out
	}
	const path = "call/update_task_details"
	const edit = `{"taskId":1,"expectedVersion":2,"description":"Revised","due":"2099-05-08"}`
	// A default name alone is insufficient, and policy cannot come from JSON.
	request(path, edit, 403)
	request(path, `{"taskId":1,"expectedVersion":2,"sharedDetailsOwner":"Jo","description":"Revised"}`, 400)
	handler = withOwner("Sam")
	request(path, edit, 403)
	testkit.Want(t, request("projects/1/tasks/1", "", 200)["sharedDetails"], any(false))
	handler = withOwner("Jo")
	snap := request("snapshot?project=1&task=1", "", 200)
	testkit.Want(t, snap["detail"].(map[string]any)["sharedDetails"], any(true))
	request(path, `{"taskId":1,"description":"Missing version"}`, 409)
	result := request(path, edit, 200)
	testkit.Want(t, result.Str("description"), "Revised")
	testkit.Want(t, result.Str("due"), "2099-05-08")
	testkit.Want(t, result.Str("assignee"), "Jo")
	testkit.Want(t, result.Str("status"), "IN_PROGRESS")
	if result["claimHash"] != nil || result["claimToken"] != nil {
		t.Fatal("editing must not expose the claim")
	}
	request(path, edit, 409)
	testkit.Want(t, request("call/check_claim", `{"taskId":1}`, 200)["valid"], any(false))
	testkit.Count(t, db, "SELECT count(*) FROM task_log WHERE task_id=1 AND from_status='IN_PROGRESS' AND to_status='IN_PROGRESS' AND note='update_task_details'", 1)
	// The original credential still works. The claim can move to blocked and
	// resume after another client changes the description a second time.
	testkit.Call(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting review"})
	request(path, `{"taskId":1,"expectedVersion":4,"description":"Revised again"}`, 200)
	request(path, `{"taskId":1,"expectedVersion":5,"title":"Replacement"}`, 409)
	testkit.Call(t, db, "update_task_status", command.Input{TaskID: 1, ClaimToken: token, Status: "IN_PROGRESS"})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND description='Revised again' AND due='2099-05-08' AND title='Review' AND status='IN_PROGRESS'", 1)
}

func TestDefaultAssigneeAPI(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Assignments"})
	handler := NewHandler(tracker.New(db, tracker.Policy{DefaultAssignee: "Alex"}), "test", new(Events), nil)
	request := func(method, path, body string) storage.Row {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "https://tracker.test/api/"+path, strings.NewReader(body))
		r.Header.Set("X-Tracker", "1")
		r.Header.Set("Authorization", "Bearer test")
		handler.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
		}
		var result storage.Row
		testkit.Must(t, json.Unmarshal(w.Body.Bytes(), &result))
		return result
	}
	testkit.Want(t, request("GET", "snapshot?project=1", "").Str("defaultAssignee"), "Alex")
	request("POST", "call/create_tasks", `{"projectId":1,"tasks":[{"title":"Named","assignee":"Jo"},{"title":"Default"},{"title":"Open","assignee":""}]}`)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE assignee=planned_owner AND ((id=1 AND assignee='Jo') OR (id=2 AND assignee='Alex') OR (id=3 AND assignee=''))", 3)
	testkit.Rejects(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1))}, "invalid_text", tracker.Policy{DefaultAssignee: "Alex"})
	claim := request("POST", "call/claim_next_task", `{"projectId":1,"category":"OTHER"}`)
	testkit.Want(t, claim["taskId"], any(float64(2)))
	testkit.Call(t, db, "update_task_status", command.Input{TaskID: 2, ClaimToken: claim.Str("claimToken"), Status: "TODO"}, tracker.Policy{DefaultAssignee: "Sam"})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=2 AND status='TODO' AND assignee='Alex'", 1)
	request("POST", "call/claim_task", `{"taskId":3,"expectedVersion":1}`)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=3 AND status='IN_PROGRESS' AND assignee='Alex'", 1)
}
