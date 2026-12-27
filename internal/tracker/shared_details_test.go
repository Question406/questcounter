package tracker

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestSharedDetailsKeepOriginalClaim(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Task details"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Review"}}})
	original := cmd(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1), Assignee: str("Jo")})
	token := original.Str("claimToken")
	s := &Server{db: db, token: "test", defaultAssignee: "Jo"}
	handler := s.Handler()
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
		want(t, w.Code, code)
		var out storage.Row
		must(t, json.Unmarshal(w.Body.Bytes(), &out))
		return out
	}
	const path = "call/update_task_details"
	const edit = `{"taskId":1,"expectedVersion":2,"description":"Revised","due":"2099-05-08"}`
	// A default name alone is insufficient, and policy cannot come from JSON.
	request(path, edit, 403)
	request(path, `{"taskId":1,"expectedVersion":2,"sharedDetailsOwner":"Jo","description":"Revised"}`, 400)
	s.sharedDetailsOwner = "Sam"
	request(path, edit, 403)
	want(t, request("projects/1/tasks/1", "", 200)["sharedDetails"], any(false))
	s.sharedDetailsOwner = "Jo"
	snap := request("snapshot?project=1&task=1", "", 200)
	want(t, snap["detail"].(map[string]any)["sharedDetails"], any(true))
	request(path, `{"taskId":1,"description":"Missing version"}`, 409)
	result := request(path, edit, 200)
	want(t, result.Str("description"), "Revised")
	want(t, result.Str("due"), "2099-05-08")
	want(t, result.Str("assignee"), "Jo")
	want(t, result.Str("status"), "IN_PROGRESS")
	if result["claimHash"] != nil || result["claimToken"] != nil {
		t.Fatal("editing must not expose the claim")
	}
	request(path, edit, 409)
	want(t, request("call/check_claim", `{"taskId":1}`, 200)["valid"], any(false))
	count(t, db, "SELECT count(*) FROM task_log WHERE task_id=1 AND from_status='IN_PROGRESS' AND to_status='IN_PROGRESS' AND note='update_task_details'", 1)
	// The original credential still works. The claim can move to blocked and
	// resume after another client changes the description a second time.
	cmd(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting review"})
	request(path, `{"taskId":1,"expectedVersion":4,"description":"Revised again"}`, 200)
	request(path, `{"taskId":1,"expectedVersion":5,"title":"Replacement"}`, 409)
	cmd(t, db, "update_task_status", command.Input{TaskID: 1, ClaimToken: token, Status: "IN_PROGRESS"})
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND description='Revised again' AND due='2099-05-08' AND title='Review' AND status='IN_PROGRESS'", 1)
}

func TestSharedDetailsAreLimited(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Access"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Check"}}})
	cmd(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1), Assignee: str("Jo")})
	policy := Policy{SharedDetailsOwner: "Jo"}
	for _, change := range []command.Input{{Title: "Retitle"}, {Assignee: str("Sam")}, {Category: str("DOC")}, {PrerequisiteTaskIDs: []int64{}}} {
		change.TaskID = 1
		change.ExpectedVersion = i(2)

		rejects(t, db, "update_task_details", change, "locked", policy)
	}
	a := command.Input{TaskID: 1, ExpectedVersion: i(2), Status: "TODO", ClaimToken: "stale"}
	rejects(t, db, "set_task_dependencies", a, "locked", policy)
	for _, op := range []string{"block_task", "report_implementation", "complete_task", "update_task_status"} {
		rejects(t, db, op, a, "claim", policy)
	}
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND version=2 AND assignee='Jo' AND status='IN_PROGRESS'", 1)
}
