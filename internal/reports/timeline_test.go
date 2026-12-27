package reports_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestTimelineSources(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Control"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "M1 · Pilot"}}})
	token := testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Assignee: new("A")}).Str("claimToken")
	testkit.Call(t, db, "complete_task", command.Input{TaskID: 1, ClaimToken: token, Summary: "Verified", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	for _, name := range []string{"Published", "Unreviewed"} {
		testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Kind: "DECISION", Title: name, Content: "Choice"})
	}
	testkit.Call(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: 1, ExpectedRevision: 1, Status: "ACTIVE"})
	testkit.Call(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Benchmark", Experiment: &command.Experiment{Day: "2027-01-09", Hypothesis: "Less time", Results: "20ms"}})
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		loc := reports.ViewerZone("America/Los_Angeles")
		testkit.Want(t, reports.LocalDay("2027-01-09T03:00:00Z", loc), "2027-01-08")
		events := reports.Timeline(q, 1, loc)
		testkit.Want(t, len(events), 5)
		done := 0
		for _, r := range events {
			if r.Str("toStatus") == "DONE" {
				done++
				testkit.Want(t, r.Str("kind"), "milestone")
				testkit.Want(t, r.Str("detail"), "Verified")
			}
			if r.Str("kind") == "decision" {
				testkit.Want(t, r.Str("title"), "Published")
			}
			if r.Str("kind") == "experiment" {
				testkit.Want(t, r.Str("day"), "2027-01-09")
			}
		}
		testkit.Want(t, done, 1)
		return nil
	})
	testkit.Must(t, err)
	testkit.Count(t, db, "SELECT count(*) FROM project_knowledge WHERE published_at IS NOT NULL", 1)
}
