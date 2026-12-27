package tracker

import (
	"context"
	"time"

	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/storage"
)

// View is valid only inside the Read callback. Multiple queries in one
// response observe a single snapshot, including task and reminder details.
type View struct{ q query }

func (s *Service) Read(ctx context.Context, fn func(View) any) (any, error) {
	return storage.Transact(ctx, s.db, func(tx storage.Tx) any {
		return fn(View{q: query{Tx: tx, policy: s.policy}})
	})
}

func (v View) Health() storage.Row {
	return storage.Row{"name": Product, "version": Release, "paused": v.q.policy.Paused}
}

func (v View) Draft(key string) storage.Row     { return v.q.editorDraft(key) }
func (v View) Channels() storage.Row            { return reminders.Channels(v.q.Tx, v.q.policy.LocalHooks) }
func (v View) Projects() []storage.Row          { return v.q.projects() }
func (v View) Search(term string) []storage.Row { return v.q.search(term) }
func (v View) Calendar(start, end, zone string) []storage.Row {
	return v.q.calendar(start, end, reports.ViewerZone(zone))
}

func (v View) ProjectHealth(zone string) []storage.Row {
	return reports.Health(v.q.Tx, time.Now().In(reports.ViewerZone(zone)))
}

func (v View) Weekly(scope, draft int64, zone string) storage.Row {
	if draft != 0 {
		return reports.WeeklyDraft(v.q.Tx, scope, draft)
	}
	return reports.Weekly(v.q.Tx, scope, time.Now().In(reports.ViewerZone(zone)))
}

func (v View) Snapshot(pid, taskID int64) storage.Row {
	q := v.q
	out := storage.Row{"projects": q.projects(), "paused": q.policy.Paused, "defaultAssignee": q.policy.DefaultAssignee,
		"inbox": reminders.Inbox(q.Tx, false), "seen": reminders.Inbox(q.Tx, true)}
	if pid == 0 {
		out["agenda"] = q.agenda()
		out["followups"] = reminders.Followups(q.Tx, 0)
		out["reviews"] = q.Rows("SELECT k.id,k.title,k.review_date,k.project_id FROM project_knowledge k JOIN project p ON p.id=k.project_id WHERE k.status='ACTIVE' AND p.status='ACTIVE' AND k.review_date<>''")
	} else {
		board := q.board(pid)
		out["board"] = board
		out["notes"] = q.Rows("SELECT * FROM project_knowledge WHERE project_id=? ORDER BY id DESC", pid)
		out["reminders"] = reminders.List(q.Tx, pid)
		out["notifications"] = reminders.Channels(q.Tx, q.policy.LocalHooks)
		if taskID != 0 {
			out["detail"] = q.taskDetail(board, taskID)
		}
	}
	return out
}

func (q query) taskDetail(project storage.Row, id int64) storage.Row {
	t := q.detail(project.Num("id"), id)
	t["followups"] = reminders.Followups(q.Tx, id)
	t["sharedDetails"] = project["status"] == "ACTIVE" && sharesTaskDetails(t, q.policy.SharedDetailsOwner)
	return t
}
