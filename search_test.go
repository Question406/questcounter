package main

import "testing"

func TestSearchAcrossProjects(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", args{Name: "Pilot"})
	cmd(t, db, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "Report", Description: "Review 10% of runs"}}})
	cmd(t, db, "submit_knowledge_draft", args{ProjectID: 1, Title: "Decision log", Kind: "DECISION", Content: "Pilot feedback"})
	_, err := transaction(db, func(q query) any {
		for term, kind := range map[string]string{"#1": "task", "10%": "task", "pilot feedback": "note", "PILOT": "project", "create_tasks": "history"} {
			rows := q.search(term)
			if len(rows) == 0 || rows[0].str("kind") != kind {
				t.Errorf("missing %s for %s", kind, term)
			}
		}
		want(t, len(q.search("   ")), 0)
		return nil
	})
	must(t, err)
}
