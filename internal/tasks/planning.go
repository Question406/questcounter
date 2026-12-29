package tasks

import (
	"slices"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

const checkCounts = `(SELECT count(*) FROM check_item WHERE task_id=t.id) AS item_count,
 (SELECT count(*) FROM check_item WHERE task_id=t.id AND checked=1) AS item_done`

func (q Board) clearPlan(id int64) {
	q.Run("UPDATE task SET plan_date='',plan_end='',day_pinned=0,day_order=0 WHERE id=?", id)
}

// planEnd preserves the number of civil days when moving a plan without
// specifying an end. Dates are independent of both time zones and deadlines.
func planEnd(t storage.Row, start string, explicit *string) string {
	if explicit != nil {
		end := validation.Date(*explicit)
		validation.Require(end == "" || (start != "" && end >= start), 422, "date")
		if end == start {
			return ""
		}
		return end
	}
	if start == "" || t.Str("planEnd") == "" {
		return ""
	}
	from, err := time.Parse(time.DateOnly, t.Str("planDate"))
	to, err2 := time.Parse(time.DateOnly, t.Str("planEnd"))
	next, err3 := time.Parse(time.DateOnly, start)
	validation.Require(err == nil && err2 == nil && err3 == nil && to.After(from), 422, "date")
	return validation.Date(next.AddDate(0, 0, int((to.Unix()-from.Unix())/86400)).Format(time.DateOnly))
}

// Daily order spans projects. Board position and automatic claim priority are independent.
func (q Board) plan(t storage.Row, a command.Input) {
	day := validation.Date(a.PlanDate)
	end := planEnd(t, day, a.PlanEnd)
	id := t.Num("id")
	validation.Require(a.BeforeID == nil || a.AfterID == nil, 422, "conflict")
	if day == "" {
		validation.Require(a.BeforeID == nil && a.AfterID == nil, 422, "conflict")
		q.clearPlan(id) // Removing a day plan leaves alerts intact.
		return
	}
	if end != t.Str("planEnd") {
		q.Run("UPDATE task SET plan_end=? WHERE id=?", end, id)
	}
	pin := t.Num("dayPinned") == 1 && t.Str("planDate") == day
	if a.Pinned != nil {
		pin = *a.Pinned
	}
	if a.BeforeID == nil && a.AfterID == nil {
		if day == t.Str("planDate") && pin == (t.Num("dayPinned") == 1) {
			return
		}
		pos := q.Number("SELECT coalesce(max(day_order),0)+1 FROM task WHERE plan_date=? AND day_pinned=?", day, pin)
		q.Run("UPDATE task SET plan_date=?,day_pinned=?,day_order=? WHERE id=?", day, pin, pos, id)
		return
	}
	anchor := a.BeforeID
	if a.AfterID != nil {
		anchor = a.AfterID
	}
	list := q.Rows(`SELECT t.id FROM task t JOIN project p ON p.id=t.project_id WHERE plan_date=? AND day_pinned=? AND t.id<>? AND t.cancelled=0 AND t.status<>'DONE' AND p.status='ACTIVE' ORDER BY day_order,t.id`, day, pin, id)
	i := slices.IndexFunc(list, func(v storage.Row) bool { return v.Num("id") == *anchor })
	validation.Require(i >= 0, 409, "conflict")
	if a.AfterID != nil {
		i++
	}
	list = slices.Insert(list, i, storage.Row{"id": id})
	for n, r := range list {
		q.Run("UPDATE task SET plan_date=?,day_pinned=?,day_order=? WHERE id=?", day, pin, n+1, r["id"])
	}
}

func (q Board) organize(t storage.Row, op string, a command.Input) storage.Row {
	validation.Version(a.Version, t.Num("version"))
	validation.Require(t["status"] != "DONE", 409, "locked")
	id := t.Num("id")
	result := storage.Row{"id": id, "version": t.Num("version") + 1}
	switch op {
	case "save_followup", "resolve_followup":
		if a.RuleID != 0 || op == "resolve_followup" {
			q.One("SELECT rule_id FROM task_alert WHERE task_id=? AND rule_id=? AND person<>'' AND closed=0", id, a.RuleID)
			reminders.StopAlerts(q.Tx, id, a.RuleID)
		}
		if op == "save_followup" {
			person := validation.Text(a.Person, 60)
			subject := validation.Text(a.Title, 130)
			result["ruleId"] = reminders.TaskAlert(q.Tx, t.Num("projectId"), id, person, subject, a)
		}
	case "plan_task":
		q.plan(t, a)
	case "save_check_item", "delete_check_item":
		if a.ItemID == 0 && op == "save_check_item" {
			result["itemId"] = q.Run("INSERT INTO check_item(task_id,title) VALUES(?,?)", id, validation.Text(a.Title, 300))
		} else {
			q.One("SELECT id FROM check_item WHERE task_id=? AND id=?", id, a.ItemID)
			if op == "delete_check_item" {
				q.Run("DELETE FROM check_item WHERE id=?", a.ItemID)
			} else {
				validation.Require(a.Checked != nil || a.Title != "", 422, "invalid_text")
				if a.Title != "" {
					q.Run("UPDATE check_item SET title=? WHERE id=?", validation.Text(a.Title, 300), a.ItemID)
				}
				if a.Checked != nil {
					q.Run("UPDATE check_item SET checked=? WHERE id=?", *a.Checked, a.ItemID)
				}
			}
		}
	}
	q.Run("UPDATE task SET version=version+1,updated_at=? WHERE id=?", storage.Now(), id)
	q.audit(id, t.Str("status"), t.Str("status"), op)
	return result
}
