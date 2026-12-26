package tracker

import (
	"cmp"
	"slices"
	"time"
)

// Scope zero denotes a review of all active projects. Drafts are deliberately
// separate from published progress, so saving a report cannot feed the next one.
func installReports(q query) {
	q.exec(`CREATE TABLE weekly_draft (
 id INTEGER PRIMARY KEY,scope INTEGER NOT NULL,end_day TEXT NOT NULL,content TEXT NOT NULL,
 updated_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1, UNIQUE(scope,end_day));`)
}

func (q query) saveWeekly(a args) row {
	if a.ProjectID != 0 {
		require(q.project(a.ProjectID).str("status") == "ACTIVE", 403, "archived")
	}
	day := date(a.ProgressDate)
	require(day != "", 422, "date")
	content := text(a.Content, 160000)
	v := q.number("SELECT coalesce(max(version),0) FROM weekly_draft WHERE scope=? AND end_day=?", a.ProjectID, day)
	version(a.ExpectedVersion, v)
	q.exec(`INSERT INTO weekly_draft(scope,end_day,content,updated_at) VALUES(?,?,?,?)
 ON CONFLICT(scope,end_day) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at,version=version+1`, a.ProjectID, day, content, now())
	return q.one("SELECT id,version FROM weekly_draft WHERE scope=? AND end_day=?", a.ProjectID, day)
}

func (q query) weekly(scope int64, at time.Time) row {
	end := at.Format(time.DateOnly)
	start := at.AddDate(0, 0, -6).Format(time.DateOnly)
	through := at.AddDate(0, 0, 7).Format(time.DateOnly)
	groups := map[string][]row{"completed": {}, "experiments": {}, "highlights": {}, "blockers": {}, "upcoming": {}}
	projects := q.rows("SELECT id,name FROM project WHERE status='ACTIVE' AND (?=0 OR id=?) ORDER BY id", scope, scope)
	require(scope == 0 || len(projects) == 1, 404, "not_found")
	for _, p := range projects {
		pid := p.num("id")
		add := func(group string, r row) {
			r["project"] = p.str("name")
			r["projectId"] = pid
			groups[group] = append(groups[group], r)
		}
		if next := q.projectNext(pid, end); next != nil && next.str("recorded") >= start {
			add("upcoming", next)
		}
		for _, r := range q.timeline(pid, at.Location()) {
			day := r.str("day")
			if day > end && day <= through && r.str("kind") == "experiment" && r.str("results") == "" && r.str("conclusion") == "" {
				add("upcoming", row{"id": r["id"], "kind": "experiment", "title": r["title"], "day": day, "reason": "planDate", "detail": r["hypothesis"]})
			}
			if day < start || day > end {
				continue
			}
			switch {
			case r.str("toStatus") == "DONE":
				add("completed", r)
			case r.str("kind") == "experiment":
				if r.str("results") != "" || r.str("conclusion") != "" {
					add("experiments", r)
				}
				if r.str("nextStep") != "" {
					add("upcoming", row{"id": r["id"], "title": r["title"], "kind": "experiment", "day": "", "detail": r["nextStep"]})
				}
			case r.str("kind") == "decision" || r.str("kind") == "progress" || r.str("stage") == "implementation":
				add("highlights", r)
			}
		}
		for _, r := range q.rows(`SELECT t.id,t.title,t.status,t.due,t.plan_date,b.detail,b.review_date FROM task t
 LEFT JOIN task_block_event b ON b.id=t.current_block_event_id WHERE t.project_id=? AND t.status<>'DONE' AND t.cancelled=0`, pid) {
			if r.str("status") == "BLOCKED" {
				add("blockers", row{"kind": "task", "title": r["title"], "id": r["id"], "detail": r["detail"], "day": r["reviewDate"]})
			}
			for _, field := range []string{"planDate", "due", "reviewDate"} {
				d := r.str(field)
				if d > end && d <= through {
					add("upcoming", row{"kind": "task", "id": r["id"], "title": r["title"], "day": d, "reason": field})
				}
			}
		}
		for _, r := range q.rows(`SELECT id,title,review_date AS day,'progress' AS kind,'reviewDate' AS reason FROM project_knowledge
 WHERE project_id=? AND status='ACTIVE' AND review_date>? AND review_date<=?`, pid, end, through) {
			add("upcoming", r)
		}
		for _, r := range q.rows(`SELECT t.id,t.title,a.person,a.subject,a.follow_at,'task' AS kind FROM task_alert a JOIN task t ON t.id=a.task_id
 WHERE t.project_id=? AND a.person<>'' AND a.closed=0 AND t.status<>'DONE' AND t.cancelled=0`, pid) {
			r["day"] = time.Unix(r.num("followAt"), 0).In(at.Location()).Format(time.DateOnly)
			add("blockers", r)
		}
	}
	for name, list := range groups {
		slices.SortStableFunc(list, func(a, b row) int {
			if a.str("day") == "" || b.str("day") == "" || name != "upcoming" && name != "blockers" {
				return cmp.Compare(b.str("day"), a.str("day"))
			}
			return cmp.Compare(a.str("day"), b.str("day"))
		})
	}
	result := row{"start": start, "end": end, "through": through, "groups": groups,
		"drafts": q.rows("SELECT id,end_day,updated_at,version FROM weekly_draft WHERE scope=? ORDER BY end_day DESC", scope)}
	if drafts := q.rows("SELECT * FROM weekly_draft WHERE scope=? AND end_day=?", scope, end); len(drafts) > 0 {
		result["draft"] = drafts[0]
	}
	return result
}
