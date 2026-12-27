package tracker

import (
	"context"
	"database/sql"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
)

func TestChannelUpgrade(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.sqlite")
	db, e := sql.Open("sqlite", path)
	must(t, e)
	_, e = db.Exec(schema)
	must(t, e)
	_, e = db.Exec("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'A','a','','')")
	must(t, e)
	s := schedule.Spec{Title: "Review", FirstAt: "2024-01-01T09:00", Frequency: "once", Timezone: "UTC", Board: true, Webhooks: []string{"http://127.0.0.1/private-a", "http://127.0.0.1/private-b"}}
	for j := 0; j < 2; j++ {
		_, e = db.Exec("INSERT INTO rule(project_id,title,spec,enabled,next_at) VALUES(1,'Review',?,1,123)", storage.JSON(s))
		must(t, e)
	}
	must(t, db.Close())
	db = database(t, path)
	count(t, db, "SELECT count(*) FROM channel", 2)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND next_at=123 AND instr(spec,'private')=0", 2)
	out, e := transaction(db, func(q query) any { return storage.JSON([]storage.Row{q.channels(true), q.reminders(1)}) })
	must(t, e)
	want(t, strings.Contains(out.(string), "private-"), false)
	cmd(t, db, "save_defaults", command.Input{ProjectID: 1, Version: i(1), Rule: &schedule.Spec{ChannelIDs: []int64{1}}})
	_, e = transaction(db, func(q query) any { return q.enqueue(1705000000) })
	must(t, e)
	cmd(t, db, "save_channel", command.Input{ChannelID: 1, Version: i(1), Name: "Team", Enabled: true, URL: "http://127.0.0.1/replaced"})
	count(t, db, "SELECT count(*) FROM delivery WHERE status='cancelled'", 2)
	count(t, db, "SELECT count(*) FROM delivery WHERE target LIKE '%replaced'", 0)
	rejects(t, db, "save_channel", command.Input{Name: "Again", URL: "http://127.0.0.1/replaced"}, "hookDuplicate")
	rejects(t, db, "save_channel", command.Input{Name: "No", URL: "https://example.invalid/test"}, "hookHost")
}

func TestInboxActions(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "A"})
	s := schedule.Spec{Board: true, Title: "Observe", Frequency: "once", FirstAt: "2024-01-01T09:00", Timezone: "UTC"}
	cmd(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &s})
	eng := scheduler{db, false, func() {}}
	must(t, eng.tick(context.Background(), 1800000000))
	cmd(t, db, "snooze", command.Input{DeliveryID: 1, Minutes: 15})
	count(t, db, "SELECT count(*) FROM delivery WHERE snooze_until IS NOT NULL", 1)
	must(t, eng.prepare(2500000000))
	cmd(t, db, "read_all", command.Input{DeliveryIDs: []int64{1}})
	count(t, db, "SELECT count(*) FROM delivery WHERE seen=1", 1)
}
