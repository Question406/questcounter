package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestWorkflow(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: " A "})
	testkit.Rejects(t, db, "create_project", command.Input{Name: "a"}, "duplicate")
	testkit.Rejects(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "a", DependsOnIndexes: []int{2}}, {Title: "b", DependsOnIndexes: []int{1}}}}, "cycle")
	testkit.Count(t, db, "SELECT count(*) FROM task", 0)
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "a"}, {Title: "b", DependsOnIndexes: []int{1}}, {Title: "c"}}})
	move := command.Input{ProjectID: 1, TaskID: 3, Version: new(int64(1)), BoardVersion: new(int64(2)), BeforeID: new(int64(1)), Status: "TODO"}
	testkit.Call(t, db, "move_task", move)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=3 AND sort_order=3 AND position=0", 1)
	testkit.Rejects(t, db, "move_task", move, "conflict")
	move.TaskID = 1
	testkit.Rejects(t, db, "move_task", move, "conflict")
	move.BoardVersion = new(int64(3))
	move.BeforeID = nil
	move.Status = "DONE"
	testkit.Rejects(t, db, "move_task", move, "transition")
	move.TaskID = 2
	move.Status = "IN_PROGRESS"
	move.Assignee = new("tester")
	testkit.Rejects(t, db, "move_task", move, "dependency")
	claim := testkit.Call(t, db, "claim_next_task", command.Input{ProjectName: "a", Category: new("OTHER"), Assignee: new("A")})
	testkit.Want(t, claim.Num("id"), int64(1))
	testkit.Rejects(t, db, "update_task_details", command.Input{TaskID: 1, Title: "change", ExpectedVersion: new(int64(2))}, "locked")
	a := command.Input{TaskID: 1, ClaimToken: "wrong"}
	testkit.Rejects(t, db, "complete_task", a, "claim")
	a.ClaimToken = claim.Str("claimToken")
	testkit.Rejects(t, db, "complete_task", a, "evidence")
	testkit.Rejects(t, db, "block_task", a, "reason")
	a.Detail = "waiting for review"
	a.BlockingTaskIDs = []int64{3}
	testkit.Call(t, db, "block_task", a)
	a.Status = "IN_PROGRESS"
	testkit.Call(t, db, "update_task_status", a)
	a.Summary = "results"
	a.VerificationResults = []command.Verification{{Name: "test", Result: "FAILED"}}
	testkit.Call(t, db, "report_implementation", a)
	testkit.Rejects(t, db, "complete_task", a, "evidence")
	testkit.Count(t, db, "SELECT count(*) FROM task_completion_evidence", 1)
	a.VerificationResults[0].Result = "PASSED"
	testkit.Call(t, db, "complete_task", a)
	testkit.Count(t, db, "SELECT count(*) FROM task_block_event WHERE cleared_at IS NOT NULL", 1)
	testkit.Count(t, db, "SELECT count(*) FROM task_completion_evidence WHERE stage='completion'", 1)
	testkit.Call(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: new(int64(1)), Assignee: new("S")})
	testkit.Rejects(t, db, "update_task_status", command.Input{TaskID: 1, Status: "IN_PROGRESS", Assignee: new("S")}, "dependency")
	testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "项目进展 · 2027-02-01", Kind: "CONVENTION", Content: "draft", SourceTaskID: new(int64(1))})
	review := command.Input{ProjectName: "A", KnowledgeID: 1, Status: "ACTIVE", ExpectedRevision: 1}
	testkit.Call(t, db, "review_knowledge", review)
	testkit.Rejects(t, db, "review_knowledge", review, "conflict")
	testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "项目进展 · 2027-02-02", Kind: "CONVENTION", Content: "unpublished"})
	out, err := tracker.New(db, tracker.Policy{}).Read(t.Context(), func(v tracker.View) any { return v.Projects()[0]["latest"] })
	testkit.Must(t, err)
	testkit.Want(t, out.(storage.Row).Str("content"), "draft")
}

func TestSimultaneousWriters(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "same"})
	board := tracker.New(db, tracker.Policy{})
	errs := make(chan error, 2)
	for _, name := range []string{"left", "right"} {
		go func() {
			_, e := board.Call(t.Context(), "update_project", command.Input{ProjectID: 1, Version: new(int64(1)), Name: name}, "")
			errs <- e
		}()
	}
	ok := 0
	for range 2 {
		if e := <-errs; e == nil {
			ok++
		} else {
			testkit.Want(t, e.Error(), "conflict")
		}
	}
	testkit.Want(t, ok, 1)
}
