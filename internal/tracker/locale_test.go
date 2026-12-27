package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestLatestProgressAcrossLanguages(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Research"})
	add := func(title, kind string) {
		note := cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: title, Kind: kind, Content: "entry"})
		cmd(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: note.Num("id"), Status: "ACTIVE", ExpectedRevision: 1})
	}
	latest := func() string {
		out, err := transaction(db, func(q query) any { return q.projects()[0]["latest"] })
		must(t, err)
		return out.(storage.Row).Str("title")
	}
	add("项目进展 · 2027-02-01", "CONVENTION")
	add("Project progress · 2027-02-08", "CONVENTION")
	add("專案進展 · 2027-01-30", "CONVENTION")
	add("Project progress · 2027-03-10", "DECISION")
	add("项目进展 · upcoming", "CONVENTION")
	want(t, latest(), "Project progress · 2027-02-08")
	add("專案進展 · 2027-02-08", "CONVENTION")
	want(t, latest(), "專案進展 · 2027-02-08")
	add("项目进展 · 2027-02-09", "CONVENTION")
	want(t, latest(), "项目进展 · 2027-02-09")
}
