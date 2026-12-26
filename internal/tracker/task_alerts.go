package tracker

func installTaskAlerts(q query) {
	q.exec(`CREATE TABLE task_alert(
 rule_id INTEGER PRIMARY KEY REFERENCES rule, task_id INTEGER NOT NULL REFERENCES task,
 person TEXT NOT NULL, subject TEXT NOT NULL, follow_at INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX task_alerts ON task_alert(task_id,closed);`)
}

// Fixed-time alerts are independent of hard deadlines. A named contact
// identifies a follow-up managed through the task, never a delivery target.
func (q query) taskAlert(pid, id int64, person, subject string, a args) int64 {
	title := subject
	if person != "" {
		title = person + " · " + subject
	}
	s := ruleSpec{Title: title, Frequency: "once", FirstAt: a.FirstAt, Timezone: a.Timezone, Board: true}
	r := q.saveRule(pid, args{Rule: &s, Enabled: true, FutureOnly: true}, false)
	rule := r.num("id")
	q.exec("INSERT INTO task_alert(rule_id,task_id,person,subject,follow_at) VALUES(?,?,?,?,?)", rule, id, person, subject, r["nextAt"])
	return rule
}

func (q query) requireEditableAlert(rule int64) {
	require(q.number("SELECT count(*) FROM task_alert WHERE rule_id=? AND (person<>'' OR closed=1)", rule) == 0, 409, "locked")
}

func (q query) stopAlerts(id, rule int64) {
	for _, a := range q.rows("SELECT rule_id FROM task_alert WHERE task_id=? AND closed=0 AND (?=0 OR rule_id=?)", id, rule, rule) {
		rid := a.num("ruleId")
		q.exec("UPDATE task_alert SET closed=1 WHERE rule_id=?", rid)
		q.exec("UPDATE rule SET enabled=0,archived=1,next_at=NULL,version=version+1 WHERE id=?", rid)
		q.reconcile(rid, ruleSpec{}, true)
		q.exec("UPDATE delivery SET seen=1,snooze_until=NULL WHERE rule_id=? AND target='board'", rid)
	}
}

func (q query) followups(taskID int64) []row {
	return q.rows(`SELECT a.rule_id,a.task_id,a.subject,a.person,a.follow_at,t.project_id,t.title,t.version,
 json_extract(r.spec,'$.timezone') AS timezone,json_extract(r.spec,'$.firstAt') AS first_at
 FROM task_alert a JOIN task t ON t.id=a.task_id JOIN project p ON t.project_id=p.id JOIN rule r ON a.rule_id=r.id
 WHERE a.closed=0 AND a.person<>'' AND p.status='ACTIVE' AND t.cancelled=0 AND t.status<>'DONE'
 AND (?=0 OR a.task_id=?) ORDER BY a.follow_at,a.rule_id`, taskID, taskID)
}

// Use one transaction and one receipt for capture, scheduling and delivery.
func (q query) quickAdd(pid int64, a args) row {
	title := text(a.Title, 200)
	batch := q.execute("create_tasks", args{defaultAssignee: a.defaultAssignee, ProjectID: pid, Tasks: []taskInput{{Title: title}}}, false)
	id := batch["ids"].([]int64)[0]
	if a.PlanDate != "" {
		q.plan(row{"id": id}, args{PlanDate: a.PlanDate})
	}
	out := row{"id": id, "version": int64(1)}
	if a.FirstAt != "" {
		out["ruleId"] = q.taskAlert(pid, id, "", title, a)
	}
	return out
}
