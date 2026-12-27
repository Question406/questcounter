package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
)

func TestHandoffAndLinkedDeadline(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Cases"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Assigned", Assignee: str("Lin")}, {Title: "Free", Due: "2099-04-10"}}})
	a := cmd(t, db, "claim_next_task", command.Input{ProjectID: 1, Category: str("OTHER"), Assignee: str("B")})
	want(t, a.Num("taskId"), int64(2))
	s := schedule.Spec{TaskID: 2, Title: "Review", LocalTime: "09:00", BeforeDays: 1, Timezone: "UTC", Board: true}
	cmd(t, db, "save_rule", command.Input{ProjectID: 1, Rule: &s, Enabled: true, TaskVersion: i(2)})
	count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-04-09 09:00')", 1)
	hand := command.Input{TaskID: 2, ExpectedVersion: i(2), Assignee: str("C"), Note: "Switch device"}
	b := cmd(t, db, "handoff_task", hand)
	rejects(t, db, "handoff_task", hand, "conflict")
	change := command.Input{TaskID: 2, ClaimToken: a.Str("claimToken"), ExpectedVersion: i(3), Due: str("2099-05-08")}
	rejects(t, db, "update_task_details", change, "claim")
	change.ClaimToken = b.Str("claimToken")
	cmd(t, db, "update_task_details", change)
	count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-05-07 09:00')", 1)
	cmd(t, db, "complete_task", command.Input{TaskID: 2, ClaimToken: b.Str("claimToken"), Summary: "Done", VerificationResults: []command.Verification{{Name: "Check", Result: "PASSED"}}})
	count(t, db, "SELECT count(*) FROM rule WHERE next_at IS NULL AND suspended=1 AND enabled=0", 1)
	cmd(t, db, "update_task_status", command.Input{TaskID: 2, Assignee: str("C"), Status: "IN_PROGRESS", RestoreRules: true})
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND suspended=0", 1)
	cmd(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: i(1)})
	rejects(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(2), Assignee: str("Lin")}, "locked")
	cmd(t, db, "restore_task", command.Input{TaskID: 1, ExpectedVersion: i(2)})
	count(t, db, "SELECT count(*) FROM task WHERE cancelled=0", 2)
}
