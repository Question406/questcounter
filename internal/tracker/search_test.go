package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestSearchAcrossProjects(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Pilot"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Report", Description: "Review 10% of runs"}}})
	testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "Decision log", Kind: "DECISION", Content: "Pilot feedback"})
	testkit.Call(t, db, "save_resource", command.Input{ProjectID: 1, Name: "Field guide", Kind: "paper", URL: "https://example.org/privatepath"})
	testkit.Call(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Outcome", Experiment: &command.Experiment{Day: "2027-01-01", Hypothesis: "Forecast", Conclusion: "Improved coverage"}})
	_, err := tracker.New(db, tracker.Policy{}).Read(t.Context(), func(v tracker.View) any {
		for term, kind := range map[string]string{"#1": "task", "10%": "task", "pilot feedback": "note", "PILOT": "project", "create_tasks": "history", "improved coverage": "experiment", "guide": "resource"} {
			rows := v.Search(term)
			if len(rows) == 0 || rows[0].Str("kind") != kind {
				t.Errorf("missing %s for %s", kind, term)
			}
		}
		testkit.Want(t, len(v.Search("   ")), 0)
		testkit.Want(t, len(v.Search("privatepath")), 0)
		return nil
	})
	testkit.Must(t, err)
}
