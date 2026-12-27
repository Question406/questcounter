package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestSearchAcrossProjects(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Pilot"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Report", Description: "Review 10% of runs"}}})
	cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "Decision log", Kind: "DECISION", Content: "Pilot feedback"})
	cmd(t, db, "save_resource", command.Input{ProjectID: 1, Name: "Field guide", Kind: "paper", URL: "https://example.org/privatepath"})
	cmd(t, db, "save_experiment", command.Input{ProjectID: 1, Title: "Outcome", Experiment: &command.Experiment{Day: "2027-01-01", Hypothesis: "Forecast", Conclusion: "Improved coverage"}})
	_, err := transaction(db, func(q query) any {
		for term, kind := range map[string]string{"#1": "task", "10%": "task", "pilot feedback": "note", "PILOT": "project", "create_tasks": "history", "improved coverage": "experiment", "guide": "resource"} {
			rows := q.search(term)
			if len(rows) == 0 || rows[0].Str("kind") != kind {
				t.Errorf("missing %s for %s", kind, term)
			}
		}
		want(t, len(q.search("   ")), 0)
		want(t, len(q.search("privatepath")), 0)
		return nil
	})
	must(t, err)
}
