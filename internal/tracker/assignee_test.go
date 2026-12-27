package tracker

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/web"
)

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
