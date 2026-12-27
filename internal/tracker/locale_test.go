package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestLatestProgressAcrossLanguages(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Research"})
	add := func(title, kind string) {
		note := testkit.Call(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: title, Kind: kind, Content: "entry"})
		testkit.Call(t, db, "review_knowledge", command.Input{ProjectID: 1, KnowledgeID: note.Num("id"), Status: "ACTIVE", ExpectedRevision: 1})
	}
	latest := func() string {
		out, err := tracker.New(db, tracker.Policy{}).Read(t.Context(), func(v tracker.View) any { return v.Projects()[0]["latest"] })
		testkit.Must(t, err)
		return out.(storage.Row).Str("title")
	}
	add("项目进展 · 2027-02-01", "CONVENTION")
	add("Project progress · 2027-02-08", "CONVENTION")
	add("專案進展 · 2027-01-30", "CONVENTION")
	add("Project progress · 2027-03-10", "DECISION")
	add("项目进展 · upcoming", "CONVENTION")
	testkit.Want(t, latest(), "Project progress · 2027-02-08")
	add("專案進展 · 2027-02-08", "CONVENTION")
	testkit.Want(t, latest(), "專案進展 · 2027-02-08")
	add("项目进展 · 2027-02-09", "CONVENTION")
	testkit.Want(t, latest(), "项目进展 · 2027-02-09")
}
