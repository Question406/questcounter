package reminders_test

import (
	"context"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestInboxActions(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "A"})
	s := schedule.Spec{Board: true, Title: "Observe", Frequency: "once", FirstAt: "2024-01-01T09:00", Timezone: "UTC"}
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &s})
	eng := reminders.NewWorker(db, false, func() {})
	testkit.Must(t, eng.Tick(context.Background(), 1800000000))
	testkit.Call(t, db, "snooze", command.Input{DeliveryID: 1, Minutes: 15})
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE snooze_until IS NOT NULL", 1)
	testkit.Must(t, eng.Prepare(t.Context(), 2500000000))
	testkit.Call(t, db, "read_all", command.Input{DeliveryIDs: []int64{1}})
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE seen=1", 1)
}
