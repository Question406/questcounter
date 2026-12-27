package reports

import (
	"cmp"
	"slices"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// SaveWeekly writes a versioned draft independently of published progress.
func SaveWeekly(q storage.Tx, a command.Input) storage.Row {
	if a.ProjectID != 0 {
		validation.Require(q.One("SELECT status FROM project WHERE id=?", a.ProjectID).Str("status") == "ACTIVE", 403, "archived")
	}
	day := validation.Date(a.ProgressDate)
	validation.Require(day != "", 422, "date")
	content := validation.Text(a.Content, 160000)
	v := q.Number("SELECT coalesce(max(version),0) FROM weekly_draft WHERE scope=? AND end_day=?", a.ProjectID, day)
	validation.Version(a.ExpectedVersion, v)
	q.Run(`INSERT INTO weekly_draft(scope,end_day,content,updated_at) VALUES(?,?,?,?)
 ON CONFLICT(scope,end_day) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at,version=version+1`, a.ProjectID, day, content, storage.Now())
	return q.One("SELECT id,version FROM weekly_draft WHERE scope=? AND end_day=?", a.ProjectID, day)
}

// Weekly groups the last seven days and upcoming work. Scope zero covers all active projects.
func Weekly(q storage.Tx, scope int64, at time.Time) storage.Row {
	end := at.Format(time.DateOnly)
	start := at.AddDate(0, 0, -6).Format(time.DateOnly)
	through := at.AddDate(0, 0, 7).Format(time.DateOnly)
	groups := map[string][]storage.Row{"completed": {}, "experiments": {}, "highlights": {}, "blockers": {}, "upcoming": {}}
	projects := q.Rows("SELECT id,name FROM project WHERE status='ACTIVE' AND (?=0 OR id=?) ORDER BY id", scope, scope)
	validation.Require(scope == 0 || len(projects) == 1, 404, "not_found")
	for _, p := range projects {
		pid := p.Num("id")
		add := func(group string, r storage.Row) {
			r["project"] = p.Str("name")
			r["projectId"] = pid
			groups[group] = append(groups[group], r)
		}
		if next := projectNext(q, pid, end); next != nil && next.Str("recorded") >= start {
			add("upcoming", next)
		}
		for _, r := range Timeline(q, pid, at.Location()) {
			day := r.Str("day")
			if day > end && day <= through && r.Str("kind") == "experiment" && r.Str("results") == "" && r.Str("conclusion") == "" {
				add("upcoming", storage.Row{"id": r["id"], "kind": "experiment", "title": r["title"], "day": day, "reason": "planDate", "detail": r["hypothesis"]})
			}
			if day < start || day > end {
				continue
			}
			switch {
			case r.Str("toStatus") == "DONE":
				add("completed", r)
			case r.Str("kind") == "experiment":
				if r.Str("results") != "" || r.Str("conclusion") != "" {
					add("experiments", r)
				}
				if r.Str("nextStep") != "" {
					add("upcoming", storage.Row{"id": r["id"], "title": r["title"], "kind": "experiment", "day": "", "detail": r["nextStep"]})
				}
			case r.Str("kind") == "decision" || r.Str("kind") == "progress" || r.Str("stage") == "implementation":
				add("highlights", r)
			}
		}
		for _, r := range q.Rows(`SELECT t.id,t.title,t.status,t.due,t.plan_date,b.detail,b.review_date FROM task t
 LEFT JOIN task_block_event b ON b.id=t.current_block_event_id WHERE t.project_id=? AND t.status<>'DONE' AND t.cancelled=0`, pid) {
			if r.Str("status") == "BLOCKED" {
				add("blockers", storage.Row{"kind": "task", "title": r["title"], "id": r["id"], "detail": r["detail"], "day": r["reviewDate"]})
			}
			for _, field := range []string{"planDate", "due", "reviewDate"} {
				d := r.Str(field)
				if d > end && d <= through {
					add("upcoming", storage.Row{"kind": "task", "id": r["id"], "title": r["title"], "day": d, "reason": field})
				}
			}
		}
		for _, r := range q.Rows(`SELECT id,title,review_date AS day,'progress' AS kind,'reviewDate' AS reason FROM project_knowledge
 WHERE project_id=? AND status='ACTIVE' AND review_date>? AND review_date<=?`, pid, end, through) {
			add("upcoming", r)
		}
		for _, r := range q.Rows(`SELECT t.id,t.title,a.person,a.subject,a.follow_at,'task' AS kind FROM task_alert a JOIN task t ON t.id=a.task_id
 WHERE t.project_id=? AND a.person<>'' AND a.closed=0 AND t.status<>'DONE' AND t.cancelled=0`, pid) {
			r["day"] = time.Unix(r.Num("followAt"), 0).In(at.Location()).Format(time.DateOnly)
			add("blockers", r)
		}
	}
	for name, list := range groups {
		slices.SortStableFunc(list, func(a, b storage.Row) int {
			if a.Str("day") == "" || b.Str("day") == "" || name != "upcoming" && name != "blockers" {
				return cmp.Compare(b.Str("day"), a.Str("day"))
			}
			return cmp.Compare(a.Str("day"), b.Str("day"))
		})
	}
	result := storage.Row{"start": start, "end": end, "through": through, "groups": groups,
		"drafts": q.Rows("SELECT id,end_day,updated_at,version FROM weekly_draft WHERE scope=? ORDER BY end_day DESC", scope)}
	if drafts := q.Rows("SELECT * FROM weekly_draft WHERE scope=? AND end_day=?", scope, end); len(drafts) > 0 {
		result["draft"] = drafts[0]
	}
	return result
}

// WeeklyDraft looks up a saved report within its original scope.
func WeeklyDraft(q storage.Tx, scope, id int64) storage.Row {
	return q.One("SELECT * FROM weekly_draft WHERE scope=? AND id=?", scope, id)
}
