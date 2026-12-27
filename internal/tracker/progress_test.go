package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestRevisionAndAgenda(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Lab"})
	a := command.Input{ProjectID: 1, Title: "Custom", Content: "Result", Kind: "CONVENTION", ProgressDate: "2027-01-01"}
	testkit.Call(t, db, "submit_knowledge_draft", a)
	a.KnowledgeID = 1
	a.ExpectedRevision = 1
	a.Title = "Updated"
	testkit.Call(t, db, "update_draft", a)
	testkit.Rejects(t, db, "update_draft", a, "conflict")
	a.ExpectedRevision = 2
	a.Status = "ACTIVE"
	testkit.Call(t, db, "review_knowledge", a)
	a.Supersedes = new(int64(1))
	a.Title = "Correction"
	testkit.Call(t, db, "submit_knowledge_draft", a)
	a.KnowledgeID = 2
	a.ExpectedRevision = 1
	testkit.Call(t, db, "review_knowledge", a)
	testkit.Count(t, db, "SELECT count(*) FROM project_knowledge WHERE status='DEPRECATED' AND title='Updated'", 1)
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B", DependsOnIndexes: []int{1}}}})
	_, err := tracker.New(db, tracker.Policy{}).Read(t.Context(), func(v tracker.View) any {
		testkit.Want(t, v.Projects()[0]["latest"].(storage.Row).Str("title"), "Correction")
		testkit.Want(t, v.Snapshot(0, 0)["agenda"].([]storage.Row)[0].Num("dependents"), int64(1))
		return nil
	})
	testkit.Must(t, err)
	testkit.Call(t, db, "project_state", command.Input{ProjectID: 1, Status: "ARCHIVED", Version: new(int64(1))})
	testkit.Rejects(t, db, "create_tasks", command.Input{ProjectID: 1}, "archived")
	testkit.Call(t, db, "project_state", command.Input{ProjectID: 1, Status: "ACTIVE", Version: new(int64(2))})
}
