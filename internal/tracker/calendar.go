package tracker

import (
	"cmp"
	"slices"
	"time"
)

// Expand the same recurrence as the scheduler, without moving its cursor.
// The visible range is half open in the viewer's zone. Civil task dates
// stay on their assigned day, even if a reminder crosses midnight.
func (q query) calendar(start, end string, zone *time.Location) []row {
	begin, err := time.ParseInLocation(time.DateOnly, start, zone)
	last, e := time.ParseInLocation(time.DateOnly, end, zone)
	require(err == nil && e == nil && last.After(begin) && !last.After(begin.AddDate(0, 0, 42)), 422, "date")
	events := []row{}
	for _, t := range q.agenda() {
		for _, k := range []string{"planDate", "due", "reviewDate"} {
			if d := t.str(k); d >= start && d < end {
				events = append(events, row{"day": d, "kind": k, "taskId": t["id"], "projectId": t["projectId"], "title": t["title"], "status": t["status"]})
			}
		}
	}
	add := func(r row, ts int64) {
		events = append(events, row{"day": time.Unix(ts, 0).In(zone).Format(time.DateOnly), "kind": "reminder", "at": ts, "ruleId": r["id"], "title": r["title"], "projectId": r["projectId"], "taskId": r["taskId"]})
	}
	const source = ` FROM rule r JOIN project p ON p.id=r.project_id LEFT JOIN task_alert a ON a.rule_id=r.id `
	const task = `coalesce(a.task_id,json_extract(r.spec,'$.taskId')) AS task_id`
	for _, r := range q.rows("SELECT DISTINCT r.id,r.project_id,d.title,d.due,"+task+source+` JOIN delivery d ON d.rule_id=r.id WHERE p.status='ACTIVE' AND d.status='sent' AND d.due>=? AND d.due<?`, begin.Unix(), last.Unix()) {
		add(r, r.num("due"))
	}
	for _, r := range q.rows("SELECT r.id,r.project_id,r.title,r.spec,r.next_at,"+task+source+` WHERE p.status='ACTIVE' AND r.enabled=1 AND r.archived=0 AND r.next_at<?`, last.Unix()) {
		rule := decodeRule(r.str("spec"))
		for next := rule.occurrence(max(begin.Unix(), r.num("nextAt"))-1, true); next != nil && *next < last.Unix(); next = rule.occurrence(*next, true) {
			add(r, *next)
		}
	}
	slices.SortStableFunc(events, func(a, b row) int {
		return cmp.Or(cmp.Compare(a.str("day"), b.str("day")), cmp.Compare(a.num("at"), b.num("at")), cmp.Compare(a.str("title"), b.str("title")))
	})
	return events
}
