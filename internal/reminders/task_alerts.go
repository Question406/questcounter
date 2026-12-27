package reminders

import (
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// TaskAlert schedules a fixed-time inbox reminder independently of the deadline.
// A named contact identifies a follow-up managed through the task.
func TaskAlert(q storage.Tx, pid, id int64, person, subject string, a command.Input) int64 {
	title := subject
	if person != "" {
		title = person + " · " + subject
	}
	s := schedule.Spec{Title: title, Frequency: "once", FirstAt: a.FirstAt, Timezone: a.Timezone, Board: true}
	r := SaveRule(q, pid, command.Input{Rule: &s, Enabled: true, FutureOnly: true}, false)
	rule := r.Num("id")
	q.Run("INSERT INTO task_alert(rule_id,task_id,person,subject,follow_at) VALUES(?,?,?,?,?)", rule, id, person, subject, r["nextAt"])
	return rule
}

func requireEditableAlert(q storage.Tx, rule int64) {
	validation.Require(q.Number("SELECT count(*) FROM task_alert WHERE rule_id=? AND (person<>'' OR closed=1)", rule) == 0, 409, "locked")
}

// StopAlerts closes a task alert or all open alerts when the rule ID is zero.
func StopAlerts(q storage.Tx, id, rule int64) {
	for _, a := range q.Rows("SELECT rule_id FROM task_alert WHERE task_id=? AND closed=0 AND (?=0 OR rule_id=?)", id, rule, rule) {
		rid := a.Num("ruleId")
		q.Run("UPDATE task_alert SET closed=1 WHERE rule_id=?", rid)
		q.Run("UPDATE rule SET enabled=0,archived=1,next_at=NULL,version=version+1 WHERE id=?", rid)
		reconcile(q, rid, schedule.Spec{}, true)
		q.Run("UPDATE delivery SET seen=1,snooze_until=NULL WHERE rule_id=? AND target='board'", rid)
	}
}

// Followups returns open follow-ups for one task or every active project when taskID is zero.
func Followups(q storage.Tx, taskID int64) []storage.Row {
	return q.Rows(`SELECT a.rule_id,a.task_id,a.subject,a.person,a.follow_at,t.project_id,t.title,t.version,
 json_extract(r.spec,'$.timezone') AS timezone,json_extract(r.spec,'$.firstAt') AS first_at
 FROM task_alert a JOIN task t ON t.id=a.task_id JOIN project p ON t.project_id=p.id JOIN rule r ON a.rule_id=r.id
 WHERE a.closed=0 AND a.person<>'' AND p.status='ACTIVE' AND t.cancelled=0 AND t.status<>'DONE'
 AND (?=0 OR a.task_id=?) ORDER BY a.follow_at,a.rule_id`, taskID, taskID)
}

// SyncDue reschedules deadline reminders and suspends them when the deadline disappears.
func SyncDue(q storage.Tx, id int64, stop, resume bool) {
	t := q.One("SELECT due FROM task WHERE id=?", id)
	for _, r := range q.Rows("SELECT * FROM rule WHERE json_extract(spec,'$.taskId')=? AND archived=0", id) {
		s := DecodeRule(r.Str("spec"))
		missing := t.Str("due") == ""
		enabled, suspended := r.Num("enabled") == 1, r.Num("suspended") == 1
		var next any
		if stop || missing {
			suspended = enabled || suspended
			enabled = false
		} else {
			s.Relative(t.Str("due"))
			next = s.Occurrence(time.Now().Unix(), true)
			enabled = enabled || resume && suspended
			suspended = false
		}
		reconcile(q, r.Num("id"), s, true)
		q.Run("UPDATE rule SET spec=?,enabled=?,suspended=?,next_at=?,version=version+1 WHERE id=?", storage.JSON(s), enabled, suspended, next, r["id"])
	}
}
