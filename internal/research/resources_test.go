package research_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestProjectResources(t *testing.T) {
	db := testkit.Fresh(t)
	for _, name := range []string{"Study", "Lab"} {
		testkit.Call(t, db, "create_project", command.Input{Name: name})
	}
	a := command.Input{ProjectID: 1, Kind: "paper", Name: "References", URL: "https://example.org/paper", RequestID: "paper"}
	testkit.Call(t, db, "save_resource", a)
	testkit.Call(t, db, "save_resource", a)
	testkit.Count(t, db, "SELECT count(*) FROM resource", 1)
	a.RequestID = ""
	for _, bad := range []string{"javascript:alert(1)", "file:///tmp/file", "https://name:password@example.org", "//example.org", "https://"} {
		a.URL = bad
		testkit.Rejects(t, db, "save_resource", a, "badReference")
	}
	a.ResourceID = 1
	a.ProjectID = 2
	a.ExpectedVersion = new(int64(1))
	testkit.Rejects(t, db, "delete_resource", a, "not_found")
	a.ProjectID = 1
	a.Kind = "directory"
	a.URL = "node:~/data/results"
	testkit.Call(t, db, "save_resource", a)
	testkit.Rejects(t, db, "delete_resource", a, "conflict")
	a.ExpectedVersion = new(int64(2))
	testkit.Call(t, db, "delete_resource", a)
	testkit.Count(t, db, "SELECT count(*) FROM resource", 0)
}
