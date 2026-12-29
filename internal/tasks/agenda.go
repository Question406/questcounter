package tasks

import "github.com/Question406/questcounter/internal/storage"

// Agenda summarizes tasks across active projects. Evidence loads on demand.
func (q Board) Agenda() []storage.Row {
	return q.Rows(`SELECT t.id,t.project_id,t.title,t.status,t.due,t.assignee,t.version,t.plan_date,t.plan_end,t.day_pinned,t.day_order,` + checkCounts + `,b.review_date,
 (SELECT count(DISTINCT child) FROM (
 SELECT d.task_id child FROM task_dependency d WHERE d.depends_on_task_id=t.id
 UNION SELECT e.task_id FROM task_block_dependency bd JOIN task_block_event e ON e.id=bd.block_event_id WHERE bd.blocking_task_id=t.id AND e.cleared_at IS NULL
 ) x JOIN task k ON k.id=x.child WHERE k.cancelled=0 AND k.status<>'DONE') AS dependents
 FROM task t JOIN project p ON p.id=t.project_id LEFT JOIN task_block_event b ON b.id=t.current_block_event_id
 WHERE p.status='ACTIVE' AND t.cancelled=0 ORDER BY t.id`)
}
