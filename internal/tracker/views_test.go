package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestSavedFilters(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "North"})
	cmd(t, db, "create_project", command.Input{Name: "South"})
	a := command.Input{ProjectID: 1, Name: "Open", View: &command.BoardFilter{Sort: "due", Body: true, Status: "TODO"}}
	cmd(t, db, "save_view", a)
	rejects(t, db, "save_view", a, "duplicate")
	a.ExpectedVersion = i(1)
	a.ViewID = 1
	a.ProjectID = 2
	rejects(t, db, "delete_view", a, "not_found")
	a.ProjectID = 1
	a.Name = "Pending"
	cmd(t, db, "save_view", a)
	rejects(t, db, "delete_view", a, "conflict")
	a.ExpectedVersion = i(2)
	cmd(t, db, "delete_view", a)
	count(t, db, "SELECT count(*) FROM saved_view", 0)
}
