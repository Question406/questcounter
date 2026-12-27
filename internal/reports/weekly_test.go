package reports_test

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestWeeklyWindowsAndSavedDrafts(t *testing.T) {
	db := testkit.Fresh(t)
	for _, name := range []string{"A", "B"} {
		testkit.Call(t, db, "create_project", command.Input{Name: name})
	}
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "One", Due: "2027-03-22"}, {Title: "Two", Due: "2027-03-23"}}})
	token := testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Assignee: new("A")}).Str("claimToken")
	testkit.Call(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting hardware"})
	token = testkit.Call(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: new(int64(1)), Assignee: new("A")}).Str("claimToken")
	testkit.Call(t, db, "complete_task", command.Input{TaskID: 2, ClaimToken: token, Summary: "Verified", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	for _, day := range []string{"2027-03-08", "2027-03-09", "2027-03-15", "2027-03-16"} {
		testkit.Call(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Run", Experiment: &command.Experiment{Day: day, Hypothesis: "Observe", Results: "5", Conclusion: "Unclear"}})
	}
	a := command.Input{Content: "Reviewed draft", ProgressDate: "2027-03-15", ExpectedVersion: new(int64(0))}
	testkit.Call(t, db, "save_weekly", a)
	testkit.Rejects(t, db, "save_weekly", a, "conflict")
	a.ExpectedVersion = new(int64(1))
	testkit.Call(t, db, "save_weekly", a)
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		// At the local start boundary, in the week crossing the DST change.
		q.Run("UPDATE task_completion_evidence SET completed_at='2027-03-09T08:00:00Z'")
		at := time.Date(2027, 3, 15, 11, 0, 0, 0, reports.ViewerZone("America/Los_Angeles"))
		v := reports.Weekly(q, 0, at)
		testkit.Want(t, v["draft"].(storage.Row).Num("version"), int64(2))
		groups := v["groups"].(map[string][]storage.Row)
		for k, n := range map[string]int{"completed": 1, "experiments": 2, "blockers": 1, "upcoming": 1, "highlights": 0} {
			testkit.Want(t, len(groups[k]), n)
		}
		testkit.Want(t, len(reports.Weekly(q, 2, at)["drafts"].([]storage.Row)), 0)
		testkit.Want(t, len(reports.Weekly(q, 2, at)["groups"].(map[string][]storage.Row)["completed"]), 0)
		return nil
	})
	testkit.Must(t, err)
	testkit.Count(t, db, "SELECT count(*) FROM project_knowledge", 0)
}

func TestPublishedNextStep(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Study"})
	at := time.Date(2027, 4, 4, 12, 0, 0, 0, time.UTC)
	for ix, body := range []string{"- 下一步：重复实验", "**Next step** · Read results", "下一步 · 待定"} {
		r := testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Kind: "CONVENTION", Title: "Update", ProgressDate: "2027-04-02", Content: body})
		testkit.Call(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: r.Num("id"), ExpectedRevision: 1, Status: "ACTIVE"})
		_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
			testkit.Want(t, reports.Health(q, at)[0]["missing"], any(ix == 2))
			list := reports.Weekly(q, 1, at)["groups"].(map[string][]storage.Row)["upcoming"]
			if ix == 2 {
				testkit.Want(t, len(list), 0)
			} else {
				testkit.Want(t, len(list), 1)
				testkit.Want(t, list[0].Str("title"), []string{"重复实验", "Read results"}[ix])
			}
			return nil
		})
		testkit.Must(t, err)
	}
}
