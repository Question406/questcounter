package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestRevisionAndAgenda(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Lab"})
	a := command.Input{ProjectID: 1, Title: "Custom", Content: "Result", Kind: "CONVENTION", ProgressDate: "2027-01-01"}
	cmd(t, db, "submit_knowledge_draft", a)
	a.KnowledgeID = 1
	a.ExpectedRevision = 1
	a.Title = "Updated"
	cmd(t, db, "update_draft", a)
	rejects(t, db, "update_draft", a, "conflict")
	a.ExpectedRevision = 2
	a.Status = "ACTIVE"
	cmd(t, db, "review_knowledge", a)
	a.Supersedes = i(1)
	a.Title = "Correction"
	cmd(t, db, "submit_knowledge_draft", a)
	a.KnowledgeID = 2
	a.ExpectedRevision = 1
	cmd(t, db, "review_knowledge", a)
	count(t, db, "SELECT count(*) FROM project_knowledge WHERE status='DEPRECATED' AND title='Updated'", 1)
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B", DependsOnIndexes: []int{1}}}})
	_, err := transaction(db, func(q query) any {
		want(t, q.projects()[0]["latest"].(storage.Row).Str("title"), "Correction")
		want(t, q.tasks().Agenda()[0].Num("dependents"), int64(1))
		return nil
	})
	must(t, err)
	cmd(t, db, "project_state", command.Input{ProjectID: 1, Status: "ARCHIVED", Version: i(1)})
	rejects(t, db, "create_tasks", command.Input{ProjectID: 1}, "archived")
	cmd(t, db, "project_state", command.Input{ProjectID: 1, Status: "ACTIVE", Version: i(2)})
}
