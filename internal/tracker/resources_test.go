package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestProjectResources(t *testing.T) {
	db := fresh(t)
	for _, name := range []string{"Study", "Lab"} {
		cmd(t, db, "create_project", command.Input{Name: name})
	}
	a := command.Input{ProjectID: 1, Kind: "paper", Name: "References", URL: "https://example.org/paper", RequestID: "paper"}
	cmd(t, db, "save_resource", a)
	cmd(t, db, "save_resource", a)
	count(t, db, "SELECT count(*) FROM resource", 1)
	a.RequestID = ""
	for _, bad := range []string{"javascript:alert(1)", "file:///tmp/file", "https://name:password@example.org", "//example.org", "https://"} {
		a.URL = bad
		rejects(t, db, "save_resource", a, "badReference")
	}
	a.ResourceID = 1
	a.ProjectID = 2
	a.ExpectedVersion = i(1)
	rejects(t, db, "delete_resource", a, "not_found")
	a.ProjectID = 1
	a.Kind = "directory"
	a.URL = "node:~/data/results"
	cmd(t, db, "save_resource", a)
	rejects(t, db, "delete_resource", a, "conflict")
	a.ExpectedVersion = i(2)
	cmd(t, db, "delete_resource", a)
	count(t, db, "SELECT count(*) FROM resource", 0)
}
