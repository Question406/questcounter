package schema_test

import (
	"database/sql"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestChannelUpgrade(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.sqlite")
	db, e := sql.Open("sqlite", path)
	testkit.Must(t, e)
	_, e = db.Exec(initialSQL)
	testkit.Must(t, e)
	_, e = db.Exec("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'A','a','','')")
	testkit.Must(t, e)
	s := schedule.Spec{Title: "Review", FirstAt: "2024-01-01T09:00", Frequency: "once", Timezone: "UTC", Board: true, Webhooks: []string{"http://127.0.0.1/private-a", "http://127.0.0.1/private-b"}}
	for j := 0; j < 2; j++ {
		_, e = db.Exec("INSERT INTO rule(project_id,title,spec,enabled,next_at) VALUES(1,'Review',?,1,123)", storage.JSON(s))
		testkit.Must(t, e)
	}
	testkit.Must(t, db.Close())
	db = testkit.Open(t, path)
	testkit.Count(t, db, "SELECT count(*) FROM channel", 2)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND next_at=123 AND instr(spec,'private')=0", 2)
	out, e := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		return storage.JSON([]storage.Row{reminders.Channels(q, true), reminders.List(q, 1)})
	})
	testkit.Must(t, e)
	testkit.Want(t, strings.Contains(out.(string), "private-"), false)
	testkit.Call(t, db, "save_defaults", command.Input{ProjectID: 1, Version: new(int64(1)), Rule: &schedule.Spec{ChannelIDs: []int64{1}}})
	_, e = storage.Transact(t.Context(), db, func(q storage.Tx) any { return reminders.Enqueue(q, 1705000000) })
	testkit.Must(t, e)
	testkit.Call(t, db, "save_channel", command.Input{ChannelID: 1, Version: new(int64(1)), Name: "Team", Enabled: true, URL: "http://127.0.0.1/replaced"})
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='cancelled'", 2)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE target LIKE '%replaced'", 0)
	testkit.Rejects(t, db, "save_channel", command.Input{Name: "Again", URL: "http://127.0.0.1/replaced"}, "hookDuplicate")
	testkit.Rejects(t, db, "save_channel", command.Input{Name: "No", URL: "https://example.invalid/test"}, "hookHost")
}
