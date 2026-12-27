package tasks_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestSavedFilters(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "North"})
	testkit.Call(t, db, "create_project", command.Input{Name: "South"})
	a := command.Input{ProjectID: 1, Name: "Open", View: &command.BoardFilter{Sort: "due", Body: true, Status: "TODO"}}
	testkit.Call(t, db, "save_view", a)
	testkit.Rejects(t, db, "save_view", a, "duplicate")
	a.ExpectedVersion = new(int64(1))
	a.ViewID = 1
	a.ProjectID = 2
	testkit.Rejects(t, db, "delete_view", a, "not_found")
	a.ProjectID = 1
	a.Name = "Pending"
	testkit.Call(t, db, "save_view", a)
	testkit.Rejects(t, db, "delete_view", a, "conflict")
	a.ExpectedVersion = new(int64(2))
	testkit.Call(t, db, "delete_view", a)
	testkit.Count(t, db, "SELECT count(*) FROM saved_view", 0)
}
