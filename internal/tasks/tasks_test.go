package tasks_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestHandoffAndLinkedDeadline(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Cases"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Assigned", Assignee: new("Lin")}, {Title: "Free", Due: "2099-04-10"}}})
	a := testkit.Call(t, db, "claim_next_task", command.Input{ProjectID: 1, Category: new("OTHER"), Assignee: new("B")})
	testkit.Want(t, a.Num("taskId"), int64(2))
	s := schedule.Spec{TaskID: 2, Title: "Review", LocalTime: "09:00", BeforeDays: 1, Timezone: "UTC", Board: true}
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Rule: &s, Enabled: true, TaskVersion: new(int64(2))})
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-04-09 09:00')", 1)
	hand := command.Input{TaskID: 2, ExpectedVersion: new(int64(2)), Assignee: new("C"), Note: "Switch device"}
	b := testkit.Call(t, db, "handoff_task", hand)
	testkit.Rejects(t, db, "handoff_task", hand, "conflict")
	change := command.Input{TaskID: 2, ClaimToken: a.Str("claimToken"), ExpectedVersion: new(int64(3)), Due: new("2099-05-08")}
	testkit.Rejects(t, db, "update_task_details", change, "claim")
	change.ClaimToken = b.Str("claimToken")
	testkit.Call(t, db, "update_task_details", change)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-05-07 09:00')", 1)
	testkit.Call(t, db, "complete_task", command.Input{TaskID: 2, ClaimToken: b.Str("claimToken"), Summary: "Done", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at IS NULL AND suspended=1 AND enabled=0", 1)
	testkit.Call(t, db, "update_task_status", command.Input{TaskID: 2, Assignee: new("C"), Status: "IN_PROGRESS", RestoreRules: true})
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND suspended=0", 1)
	testkit.Call(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1))})
	testkit.Rejects(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(2)), Assignee: new("Lin")}, "locked")
	testkit.Call(t, db, "restore_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(2))})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE cancelled=0", 2)
}
