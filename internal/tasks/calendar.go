package tasks

import (
	"cmp"
	"slices"
	"time"

	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Calendar expands the same recurrence as the scheduler without moving its cursor.
// The visible range is half open in the viewer's zone. Civil task dates
// stay on their assigned day, even if a reminder crosses midnight.
func (q Board) Calendar(start, end string, zone *time.Location) []storage.Row {
	begin, err := time.ParseInLocation(time.DateOnly, start, zone)
	last, e := time.ParseInLocation(time.DateOnly, end, zone)
	validation.Require(err == nil && e == nil && last.After(begin) && !last.After(begin.AddDate(0, 0, 42)), 422, "date")
	events := []storage.Row{}
	for _, t := range q.Agenda() {
		for _, k := range []string{"planDate", "due", "reviewDate"} {
			d := t.Str(k)
			through := d
			if k == "planDate" {
				through = max(d, t.Str("planEnd"))
			}
			if d == "" || through < start || d >= end {
				continue
			}
			event := storage.Row{"day": max(d, start), "kind": k, "taskId": t["id"], "projectId": t["projectId"], "title": t["title"], "status": t["status"]}
			if through > d {
				event["planDate"] = d
				event["planEnd"] = through
			}
			events = append(events, event)
		}
	}
	add := func(r storage.Row, ts int64) {
		events = append(events, storage.Row{"day": time.Unix(ts, 0).In(zone).Format(time.DateOnly), "kind": "reminder", "at": ts, "ruleId": r["id"], "title": r["title"], "projectId": r["projectId"], "taskId": r["taskId"]})
	}
	const source = ` FROM rule r JOIN project p ON p.id=r.project_id LEFT JOIN task_alert a ON a.rule_id=r.id `
	const task = `coalesce(a.task_id,json_extract(r.spec,'$.taskId')) AS task_id`
	for _, r := range q.Rows("SELECT DISTINCT r.id,r.project_id,d.title,d.due,"+task+source+` JOIN delivery d ON d.rule_id=r.id WHERE p.status='ACTIVE' AND d.status='sent' AND d.due>=? AND d.due<?`, begin.Unix(), last.Unix()) {
		add(r, r.Num("due"))
	}
	for _, r := range q.Rows("SELECT r.id,r.project_id,r.title,r.spec,r.next_at,"+task+source+` WHERE p.status='ACTIVE' AND r.enabled=1 AND r.archived=0 AND r.next_at<?`, last.Unix()) {
		rule := reminders.DecodeRule(r.Str("spec"))
		for next := rule.Occurrence(max(begin.Unix(), r.Num("nextAt"))-1, true); next != nil && *next < last.Unix(); next = rule.Occurrence(*next, true) {
			add(r, *next)
		}
	}
	slices.SortStableFunc(events, func(a, b storage.Row) int {
		return cmp.Or(cmp.Compare(a.Str("day"), b.Str("day")), cmp.Compare(a.Num("at"), b.Num("at")), cmp.Compare(a.Str("title"), b.Str("title")))
	})
	return events
}
