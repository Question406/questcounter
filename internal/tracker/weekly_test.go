package tracker

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestWeeklyWindowsAndSavedDrafts(t *testing.T) {
	db := fresh(t)
	for _, name := range []string{"A", "B"} {
		cmd(t, db, "create_project", command.Input{Name: name})
	}
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "One", Due: "2027-03-22"}, {Title: "Two", Due: "2027-03-23"}}})
	token := cmd(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1), Assignee: str("A")}).Str("claimToken")
	cmd(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting hardware"})
	token = cmd(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: i(1), Assignee: str("A")}).Str("claimToken")
	cmd(t, db, "complete_task", command.Input{TaskID: 2, ClaimToken: token, Summary: "Verified", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	for _, day := range []string{"2027-03-08", "2027-03-09", "2027-03-15", "2027-03-16"} {
		cmd(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Run", Experiment: &command.Experiment{Day: day, Hypothesis: "Observe", Results: "5", Conclusion: "Unclear"}})
	}
	a := command.Input{Content: "Reviewed draft", ProgressDate: "2027-03-15", ExpectedVersion: i(0)}
	cmd(t, db, "save_weekly", a)
	rejects(t, db, "save_weekly", a, "conflict")
	a.ExpectedVersion = i(1)
	cmd(t, db, "save_weekly", a)
	_, err := transaction(db, func(q query) any {
		// At the local start boundary, in the week crossing the DST change.
		q.Run("UPDATE task_completion_evidence SET completed_at='2027-03-09T08:00:00Z'")
		at := time.Date(2027, 3, 15, 11, 0, 0, 0, viewerZone("America/Los_Angeles"))
		v := q.weekly(0, at)
		want(t, v["draft"].(storage.Row).Num("version"), int64(2))
		groups := v["groups"].(map[string][]storage.Row)
		for k, n := range map[string]int{"completed": 1, "experiments": 2, "blockers": 1, "upcoming": 1, "highlights": 0} {
			want(t, len(groups[k]), n)
		}
		want(t, len(q.weekly(2, at)["drafts"].([]storage.Row)), 0)
		want(t, len(q.weekly(2, at)["groups"].(map[string][]storage.Row)["completed"]), 0)
		return nil
	})
	must(t, err)
	count(t, db, "SELECT count(*) FROM project_knowledge", 0)
}

func TestPublishedNextStep(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Study"})
	at := time.Date(2027, 4, 4, 12, 0, 0, 0, time.UTC)
	for ix, body := range []string{"- 下一步：重复实验", "**Next step** · Read results", "下一步 · 待定"} {
		r := cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Kind: "CONVENTION", Title: "Update", ProgressDate: "2027-04-02", Content: body})
		cmd(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: r.Num("id"), ExpectedRevision: 1, Status: "ACTIVE"})
		_, err := transaction(db, func(q query) any {
			want(t, q.projectHealth(at)[0]["missing"], any(ix == 2))
			list := q.weekly(1, at)["groups"].(map[string][]storage.Row)["upcoming"]
			if ix == 2 {
				want(t, len(list), 0)
			} else {
				want(t, len(list), 1)
				want(t, list[0].Str("title"), []string{"重复实验", "Read results"}[ix])
			}
			return nil
		})
		must(t, err)
	}
}
