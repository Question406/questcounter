package tracker

import (
	"time"

	"github.com/Question406/questcounter/internal/storage"
)

// Health signals use evidence dates, not project.updated_at, which also changes
// for cosmetic edits, reminders and other administrative operations.
func (q query) projectHealth(at time.Time) []storage.Row {
	today := at.Format(time.DateOnly)
	limit := at.AddDate(0, 0, 7).Format(time.DateOnly)
	stale := at.AddDate(0, 0, -14).Format(time.DateOnly)
	out := []storage.Row{}
	for _, p := range q.Rows("SELECT id,name,created_at FROM project WHERE status='ACTIVE' ORDER BY id") {
		pid := p.Num("id")
		last := localDay(p.Str("createdAt"), at.Location())
		for _, r := range q.Rows(`SELECT max(e.completed_at) AS stamp FROM task_completion_evidence e JOIN task t ON e.task_id=t.id WHERE t.project_id=?
 UNION ALL SELECT max(l.created_at) FROM task_log l JOIN task t ON t.id=l.task_id WHERE t.project_id=? AND l.from_status<>l.to_status AND l.to_status IN ('IN_PROGRESS','DONE')
 UNION ALL SELECT max(coalesce(published_at,created_at)) FROM project_knowledge WHERE project_id=? AND kind='DECISION' AND status='ACTIVE'
 UNION ALL SELECT max(progress_date) FROM project_knowledge WHERE project_id=? AND kind='CONVENTION' AND status='ACTIVE' AND progress_date<=?
 UNION ALL SELECT max(day) FROM experiment WHERE project_id=? AND archived=0 AND day<=? AND (results<>'' OR conclusion<>'')`, pid, pid, pid, pid, today, pid, today) {
			day := localDay(r.Str("stamp"), at.Location())
			if day > last && day <= today {
				last = day
			}
		}
		due := q.Rows("SELECT id,title,due FROM task WHERE project_id=? AND cancelled=0 AND status<>'DONE' AND due<>'' AND due<? ORDER BY due,id", pid, limit)
		late := q.Rows(`SELECT t.id,t.title,a.rule_id,a.person,a.subject,a.follow_at FROM task_alert a JOIN task t ON t.id=a.task_id
 WHERE t.project_id=? AND a.person<>'' AND a.closed=0 AND a.follow_at<=? AND t.status<>'DONE' AND t.cancelled=0 ORDER BY a.follow_at`, pid, at.Unix())
		next := q.Number(`SELECT EXISTS(SELECT 1 FROM task t WHERE t.project_id=? AND t.cancelled=0 AND t.status IN ('TODO','IN_PROGRESS')
 AND NOT EXISTS(SELECT 1 FROM task_dependency d JOIN task pre ON d.depends_on_task_id=pre.id WHERE d.task_id=t.id AND pre.status<>'DONE')
 AND NOT EXISTS(SELECT 1 FROM task_alert a WHERE a.task_id=t.id AND a.person<>'' AND a.closed=0))
 OR EXISTS(SELECT 1 FROM task_alert a JOIN task t ON t.id=a.task_id WHERE t.project_id=? AND a.closed=0 AND a.person<>'' AND a.follow_at>?)
 OR EXISTS(SELECT 1 FROM project_knowledge WHERE project_id=? AND status='ACTIVE' AND review_date>=?)
 OR EXISTS(SELECT 1 FROM task_block_event b JOIN task t ON t.id=b.task_id WHERE t.project_id=? AND b.cleared_at IS NULL AND b.review_date>=?)
 OR coalesce((SELECT next_step<>'' FROM experiment WHERE project_id=? AND archived=0 ORDER BY day DESC,id DESC LIMIT 1),0)`,
			pid, pid, at.Unix(), pid, today, pid, today, pid)
		out = append(out, storage.Row{"projectId": pid, "name": p["name"], "last": last, "stale": last != "" && last <= stale, "missing": next == 0 && q.projectNext(pid, today) == nil, "deadlines": due, "waiting": late})
	}
	return out
}
