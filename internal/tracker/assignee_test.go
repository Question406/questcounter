package tracker

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/web"
)

func TestDefaultAssigneeAPI(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Assignments"})
	s := &Server{db: db, token: "test", defaultAssignee: "Alex"}
	handler := s.Handler()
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
		must(t, json.Unmarshal(w.Body.Bytes(), &result))
		return result
	}
	want(t, request("GET", "snapshot?project=1", "").Str("defaultAssignee"), "Alex")
	request("POST", "call/create_tasks", `{"projectId":1,"tasks":[{"title":"Named","assignee":"Jo"},{"title":"Default"},{"title":"Open","assignee":""}]}`)
	count(t, db, "SELECT count(*) FROM task WHERE assignee=planned_owner AND ((id=1 AND assignee='Jo') OR (id=2 AND assignee='Alex') OR (id=3 AND assignee=''))", 3)
	rejects(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1)}, "invalid_text", Policy{DefaultAssignee: "Alex"})
	claim := request("POST", "call/claim_next_task", `{"projectId":1,"category":"OTHER"}`)
	want(t, claim["taskId"], any(float64(2)))
	cmd(t, db, "update_task_status", command.Input{TaskID: 2, ClaimToken: claim.Str("claimToken"), Status: "TODO"}, Policy{DefaultAssignee: "Sam"})
	count(t, db, "SELECT count(*) FROM task WHERE id=2 AND status='TODO' AND assignee='Alex'", 1)
	request("POST", "call/claim_task", `{"taskId":3,"expectedVersion":1}`)
	count(t, db, "SELECT count(*) FROM task WHERE id=3 AND status='IN_PROGRESS' AND assignee='Alex'", 1)
}

func TestDefaultAssigneeReceipts(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Requests"})
	batch := command.Input{ProjectID: 1, RequestID: "new", Tasks: []command.Task{{Title: "Task"}}}
	policy := Policy{DefaultAssignee: "Alex"}
	cmd(t, db, "create_tasks", batch, policy)
	policy.DefaultAssignee = "Sam"
	cmd(t, db, "create_tasks", batch, policy)
	count(t, db, "SELECT count(*) FROM task WHERE assignee='Alex'", 1)
	batch.Tasks[0].Assignee = str("")
	rejects(t, db, "create_tasks", batch, "request_id", policy)
	batch.RequestID = "blank"
	cmd(t, db, "create_tasks", batch, policy)
	batch.Tasks[0].Assignee = nil
	rejects(t, db, "create_tasks", batch, "request_id", policy)

	// A request with no configured default leaves the task unassigned.
	policy.DefaultAssignee = ""
	batch.RequestID = "legacy"
	cmd(t, db, "create_tasks", batch, policy)
	count(t, db, "SELECT count(*) FROM task WHERE assignee=''", 2)
	// Simulate replay of a receipt written before optional assignees.
	batch.Tasks[0].Assignee = str("")
	_, err := db.Exec("UPDATE creation SET fingerprint=? WHERE request_id='legacy'", creationKey("create_tasks", batch))
	must(t, err)
	batch.Tasks[0].Assignee = nil
	policy.DefaultAssignee = "Sam"
	cmd(t, db, "create_tasks", batch, policy)
	count(t, db, "SELECT count(*) FROM task", 3)
}

func TestDefaultAssigneeTemplate(t *testing.T) {
	for _, lang := range []string{"en", "zh-CN", "zh-TW"} {
		b, err := web.Catalog(lang)
		must(t, err)
		var catalog map[string]string
		must(t, json.Unmarshal(b, &catalog))
		filled := strings.ReplaceAll(catalog["snapshot"], "{assignee}", " · Alex")
		blank := strings.ReplaceAll(catalog["snapshot"], "{assignee}", "")
		want(t, strings.Contains(filled, "Alex"), true)
		want(t, originalTemplate(filled, "Alex"), true)
		want(t, originalTemplate(blank, "Alex"), true)
		want(t, originalTemplate(filled+"\nReviewed", "Alex"), false)
		want(t, originalTemplate(catalog["decisionTemplate"], "Alex"), true)
	}
}
