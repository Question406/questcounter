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
type View struct{ q boardTx }

// Read runs all queries in fn on one SQLite snapshot tied to ctx.
func (s *Service) Read(ctx context.Context, fn func(View) any) (any, error) {
	return storage.Transact(ctx, s.db, func(tx storage.Tx) any {
		return fn(View{q: boardTx{Tx: tx, policy: s.policy}})
	})
}

// Health describes the running build and whether delivery is paused.
func (s *Service) Health() storage.Row {
	return storage.Row{"name": Product, "version": Release, "paused": s.policy.Paused}
}

// Ready checks a board table on the same connection used by commands.
func (s *Service) Ready(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	var ok int
	return s.db.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM project)").Scan(&ok)
}

// Draft reads an editor draft and its synchronization version.
func (v View) Draft(key string) storage.Row { return v.q.editorDraft(key) }

// Channels lists available destinations and their current use.
func (v View) Channels() storage.Row { return reminders.Channels(v.q.Tx, v.q.policy.LocalHooks) }

// Projects returns project counts and the latest published progress for each project.
func (v View) Projects() []storage.Row { return v.q.projects() }

// Search looks across projects with a separate limit for each result type.
func (v View) Search(term string) []storage.Row { return v.q.search(term) }

// Calendar returns tasks and reminders in a half-open range of local dates.
func (v View) Calendar(start, end, zone string) []storage.Row {
	return v.q.tasks().Calendar(start, end, reports.ViewerZone(zone))
}

// ProjectHealth evaluates project activity in the viewer's time zone.
func (v View) ProjectHealth(zone string) []storage.Row {
	return reports.Health(v.q.Tx, time.Now().In(reports.ViewerZone(zone)))
}

// Weekly loads a saved draft or generates the current report if draft is zero.
func (v View) Weekly(scope, draft int64, zone string) storage.Row {
	if draft != 0 {
		return reports.WeeklyDraft(v.q.Tx, scope, draft)
	}
	return reports.Weekly(v.q.Tx, scope, time.Now().In(reports.ViewerZone(zone)))
}

// Snapshot returns the global agenda for pid zero or a project board with optional task detail.
func (v View) Snapshot(pid, taskID int64) storage.Row {
	q := v.q
	out := storage.Row{"projects": q.projects(), "paused": q.policy.Paused, "defaultAssignee": q.policy.DefaultAssignee,
		"inbox": reminders.Inbox(q.Tx, false), "seen": reminders.Inbox(q.Tx, true)}
	if pid == 0 {
		out["agenda"] = q.tasks().Agenda()
		out["followups"] = reminders.Followups(q.Tx, 0)
		out["reviews"] = q.Rows("SELECT k.id,k.title,k.review_date,k.project_id FROM project_knowledge k JOIN project p ON p.id=k.project_id WHERE k.status='ACTIVE' AND p.status='ACTIVE' AND k.review_date<>''")
	} else {
		board := q.tasks().Snapshot(q.project(pid))
		out["board"] = board
		out["notes"] = q.Rows("SELECT * FROM project_knowledge WHERE project_id=? ORDER BY id DESC", pid)
		out["reminders"] = reminders.List(q.Tx, pid)
		out["notifications"] = reminders.Channels(q.Tx, q.policy.LocalHooks)
		if taskID != 0 {
			out["detail"] = q.tasks().Detail(board, taskID)
		}
	}
	return out
}
