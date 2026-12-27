package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestTimelineSources(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Control"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "M1 · Pilot"}}})
	token := cmd(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1), Assignee: str("A")}).Str("claimToken")
	cmd(t, db, "complete_task", command.Input{TaskID: 1, ClaimToken: token, Summary: "Verified", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	for _, name := range []string{"Published", "Unreviewed"} {
		cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Kind: "DECISION", Title: name, Content: "Choice"})
	}
	cmd(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: 1, ExpectedRevision: 1, Status: "ACTIVE"})
	cmd(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Benchmark", Experiment: &command.Experiment{Day: "2027-01-09", Hypothesis: "Less time", Results: "20ms"}})
	_, err := transaction(db, func(q query) any {
		loc := viewerZone("America/Los_Angeles")
		want(t, localDay("2027-01-09T03:00:00Z", loc), "2027-01-08")
		events := q.timeline(1, loc)
		want(t, len(events), 5)
		done := 0
		for _, r := range events {
			if r.Str("toStatus") == "DONE" {
				done++
				want(t, r.Str("kind"), "milestone")
				want(t, r.Str("detail"), "Verified")
			}
			if r.Str("kind") == "decision" {
				want(t, r.Str("title"), "Published")
			}
			if r.Str("kind") == "experiment" {
				want(t, r.Str("day"), "2027-01-09")
			}
		}
		want(t, done, 1)
		return nil
	})
	must(t, err)
	count(t, db, "SELECT count(*) FROM project_knowledge WHERE published_at IS NOT NULL", 1)
}
