package tracker

import "slices"

func installPlanning(q query) {
	q.exec(`ALTER TABLE task ADD COLUMN plan_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE task ADD COLUMN day_pinned INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE task ADD COLUMN day_order INTEGER NOT NULL DEFAULT 0;
 CREATE INDEX day_plan ON task(plan_date, day_pinned, day_order);
 CREATE TABLE check_item(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, title TEXT NOT NULL, checked INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX checklist ON check_item(task_id, id);`)
}

const checkCounts = `(SELECT count(*) FROM check_item WHERE task_id=t.id) AS item_count,
 (SELECT count(*) FROM check_item WHERE task_id=t.id AND checked=1) AS item_done`

func (q query) clearPlan(id int64) {
	q.exec("UPDATE task SET plan_date='',day_pinned=0,day_order=0 WHERE id=?", id)
}

// Daily order spans projects. Board position and automatic claim priority are independent.
func (q query) plan(t row, a args) {
	day := date(a.PlanDate)
	id := t.num("id")
	require(a.BeforeID == nil || a.AfterID == nil, 422, "conflict")
	if day == "" {
		require(a.BeforeID == nil && a.AfterID == nil, 422, "conflict")
		q.clearPlan(id) // Removing a day plan leaves alerts intact.
		return
	}
	pin := t.num("dayPinned") == 1 && t.str("planDate") == day
	if a.Pinned != nil {
		pin = *a.Pinned
	}
	if a.BeforeID == nil && a.AfterID == nil {
		if day == t.str("planDate") && pin == (t.num("dayPinned") == 1) {
			return
		}
		pos := q.number("SELECT coalesce(max(day_order),0)+1 FROM task WHERE plan_date=? AND day_pinned=?", day, pin)
		q.exec("UPDATE task SET plan_date=?,day_pinned=?,day_order=? WHERE id=?", day, pin, pos, id)
		return
	}
	anchor := a.BeforeID
	if a.AfterID != nil {
		anchor = a.AfterID
	}
	list := q.rows(`SELECT t.id FROM task t JOIN project p ON p.id=t.project_id WHERE plan_date=? AND day_pinned=? AND t.id<>? AND t.cancelled=0 AND t.status<>'DONE' AND p.status='ACTIVE' ORDER BY day_order,t.id`, day, pin, id)
	i := slices.IndexFunc(list, func(v row) bool { return v.num("id") == *anchor })
	require(i >= 0, 409, "conflict")
	if a.AfterID != nil {
		i++
	}
	list = slices.Insert(list, i, row{"id": id})
	for n, r := range list {
		q.exec("UPDATE task SET plan_date=?,day_pinned=?,day_order=? WHERE id=?", day, pin, n+1, r["id"])
	}
}

func (q query) organize(t row, op string, a args) row {
	version(a.Version, t.num("version"))
	require(t["status"] != "DONE", 409, "locked")
	id := t.num("id")
	result := row{"id": id, "version": t.num("version") + 1}
	switch op {
	case "save_followup", "resolve_followup":
		if a.RuleID != 0 || op == "resolve_followup" {
			q.one("SELECT rule_id FROM task_alert WHERE task_id=? AND rule_id=? AND person<>'' AND closed=0", id, a.RuleID)
			q.stopAlerts(id, a.RuleID)
		}
		if op == "save_followup" {
			person := text(a.Person, 60)
			subject := text(a.Title, 130)
			result["ruleId"] = q.taskAlert(t.num("projectId"), id, person, subject, a)
		}
	case "plan_task":
		q.plan(t, a)
	case "save_check_item", "delete_check_item":
		if a.ItemID == 0 && op == "save_check_item" {
			result["itemId"] = q.exec("INSERT INTO check_item(task_id,title) VALUES(?,?)", id, text(a.Title, 300))
		} else {
			q.one("SELECT id FROM check_item WHERE task_id=? AND id=?", id, a.ItemID)
			if op == "delete_check_item" {
				q.exec("DELETE FROM check_item WHERE id=?", a.ItemID)
			} else {
				require(a.Checked != nil || a.Title != "", 422, "invalid_text")
				if a.Title != "" {
					q.exec("UPDATE check_item SET title=? WHERE id=?", text(a.Title, 300), a.ItemID)
				}
				if a.Checked != nil {
					q.exec("UPDATE check_item SET checked=? WHERE id=?", *a.Checked, a.ItemID)
				}
			}
		}
	}
	q.exec("UPDATE task SET version=version+1,updated_at=? WHERE id=?", now(), id)
	q.audit(id, t.str("status"), t.str("status"), op)
	return result
}
