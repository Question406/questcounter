package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestDeviceDraftConflict(t *testing.T) {
	db := testkit.Fresh(t)
	a := command.Input{DraftKey: "task:2:4", Content: `{"title":"Test","description":"see appendix"}`, ExpectedVersion: new(int64(0))}
	r := testkit.Call(t, db, "sync_draft", a)
	testkit.Want(t, r.Num("version"), int64(1))
	testkit.Rejects(t, db, "sync_draft", a, "conflict")
	a.Content = ""
	a.ExpectedVersion = new(int64(1))
	testkit.Call(t, db, "sync_draft", a)
	testkit.Rejects(t, db, "sync_draft", a, "conflict")
	a.DraftKey = "channel:1"
	testkit.Rejects(t, db, "sync_draft", a, "invalid_text")
	testkit.Count(t, db, "SELECT count(*) FROM editor_draft WHERE content='' AND version=2", 1)
	testkit.Count(t, db, "SELECT count(*) FROM task", 0)
}
