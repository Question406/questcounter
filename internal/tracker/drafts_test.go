package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestDeviceDraftConflict(t *testing.T) {
	db := fresh(t)
	a := command.Input{DraftKey: "task:2:4", Content: `{"title":"Test","description":"see appendix"}`, ExpectedVersion: i(0)}
	r := cmd(t, db, "sync_draft", a)
	want(t, r.Num("version"), int64(1))
	rejects(t, db, "sync_draft", a, "conflict")
	a.Content = ""
	a.ExpectedVersion = i(1)
	cmd(t, db, "sync_draft", a)
	rejects(t, db, "sync_draft", a, "conflict")
	a.DraftKey = "channel:1"
	rejects(t, db, "sync_draft", a, "invalid_text")
	count(t, db, "SELECT count(*) FROM editor_draft WHERE content='' AND version=2", 1)
	count(t, db, "SELECT count(*) FROM task", 0)
}
