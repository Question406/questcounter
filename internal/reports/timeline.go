// Package reports builds timelines, project health summaries and weekly reports.
package reports

import (
	"cmp"
	"regexp"
	"slices"
	"time"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// ViewerZone defaults an omitted time zone to UTC and rejects server-local time.
func ViewerZone(zone string) *time.Location {
	if zone == "" {
		return time.UTC
	}
	loc, err := time.LoadLocation(zone)
	validation.Require(err == nil && zone != "Local", 422, "timezone")
	return loc
}

// LocalDay converts a timestamp to a viewer date and preserves date-only records.
func LocalDay(raw string, loc *time.Location) string {
	ts, err := time.Parse(time.RFC3339Nano, raw)
	if err == nil {
		return ts.In(loc).Format(time.DateOnly)
	}
	// Imported date-only values are civil dates.
	if len(raw) >= 10 {
		if _, e := time.Parse(time.DateOnly, raw[:10]); e == nil {
			return raw[:10]
		}
	}
	return ""
}

var milestone = regexp.MustCompile(`(?i)^\s*M[0-9]+(?:\b|[·：])`)

// Timeline supplies both project history and weekly reviews. The date of
// a reported observation is independent of when its description was edited.
func Timeline(q storage.Tx, pid int64, loc *time.Location) []storage.Row {
	events := []storage.Row{}
	add := func(r storage.Row, kind string) {
		if r.Str("day") == "" {
			r["day"] = LocalDay(r.Str("at"), loc)
		}
		r["kind"] = kind
		events = append(events, r)
	}
	for _, r := range q.Rows(`SELECT t.id,t.project_id,t.title,t.due,t.cancelled,l.created_at AS at,l.from_status,l.to_status,l.note AS detail
 FROM task_log l JOIN task t ON l.task_id=t.id WHERE t.project_id=?
 AND (l.to_status<>'DONE' OR NOT EXISTS (SELECT 1 FROM task_completion_evidence e WHERE e.task_id=t.id AND e.stage='completion'))
 AND (coalesce(l.from_status,'')<>l.to_status OR l.note IN ('restore_task','cancel_task','save_followup','resolve_followup')) ORDER BY l.id DESC`, pid) {
		kind := "task"
		if milestone.MatchString(r.Str("title")) {
			kind = "milestone"
		}
		add(r, kind)
	}
	for _, r := range q.Rows(`SELECT t.id,t.project_id,t.title,t.cancelled,t.due,e.stage,e.summary AS detail,e.completed_at AS at,e.commit_ref
 FROM task_completion_evidence e JOIN task t ON e.task_id=t.id WHERE t.project_id=? ORDER BY e.id DESC`, pid) {
		kind := "evidence"
		if r.Str("stage") == "completion" {
			r["toStatus"] = "DONE"
			kind = "task"
		}
		if milestone.MatchString(r.Str("title")) {
			kind = "milestone"
		}
		add(r, kind)
	}
	for _, r := range q.Rows(`SELECT id,project_id,title,kind,progress_date AS day,coalesce(published_at,created_at) AS at,
 substr(content,1,1000) AS detail FROM project_knowledge WHERE project_id=? AND status='ACTIVE' AND
 (kind='DECISION' OR (kind='CONVENTION' AND progress_date<>'')) ORDER BY id DESC`, pid) {
		if r.Str("kind") == "DECISION" {
			add(r, "decision")
		} else {
			add(r, "progress")
		}
	}
	for _, r := range q.Rows(`SELECT id,project_id,title,day,updated_at AS at,hypothesis,results,conclusion,next_step,gpu_hours,wandb
 FROM experiment WHERE project_id=? AND archived=0 ORDER BY id DESC`, pid) {
		add(r, "experiment")
	}
	slices.SortStableFunc(events, func(a, b storage.Row) int {
		if n := cmp.Compare(b.Str("day"), a.Str("day")); n != 0 {
			return n
		}
		return cmp.Compare(b.Str("at"), a.Str("at"))
	})
	return events
}
