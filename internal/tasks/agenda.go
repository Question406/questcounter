package tasks

import "github.com/Question406/questcounter/internal/storage"

// Agenda summarizes tasks across active projects. Evidence loads on demand.
func (q Board) Agenda() []storage.Row {
	rows := q.Rows(`SELECT t.id,t.project_id,t.title,t.status,t.due,t.assignee,t.version,t.plan_date,t.plan_end,t.day_pinned,t.day_order,` + checkCounts + `,b.review_date,
 (SELECT count(DISTINCT child) FROM (
 SELECT d.task_id child FROM task_dependency d WHERE d.depends_on_task_id=t.id
 UNION SELECT e.task_id FROM task_block_dependency bd JOIN task_block_event e ON e.id=bd.block_event_id WHERE bd.blocking_task_id=t.id AND e.cleared_at IS NULL
 ) x JOIN task k ON k.id=x.child WHERE k.cancelled=0 AND k.status<>'DONE') AS dependents
 FROM task t JOIN project p ON p.id=t.project_id LEFT JOIN task_block_event b ON b.id=t.current_block_event_id
 WHERE p.status='ACTIVE' AND t.cancelled=0 ORDER BY t.id`)
	// Include only outstanding links, including the blockers on an open block.
	parents := map[int64][]int64{}
	for _, edge := range q.Rows(`SELECT links.child, links.parent FROM (
 SELECT task_id child, depends_on_task_id parent FROM task_dependency
 UNION SELECT b.task_id, bd.blocking_task_id FROM task_block_dependency bd
 JOIN task_block_event b ON b.id=bd.block_event_id WHERE b.cleared_at IS NULL
 ) links JOIN task p ON p.id=links.parent WHERE p.status<>'DONE' AND p.cancelled=0 ORDER BY links.child,links.parent`) {
		id := edge.Num("child")
		parents[id] = append(parents[id], edge.Num("parent"))
	}
	for _, r := range rows {
		if ids := parents[r.Num("id")]; len(ids) > 0 {
			r["waitingFor"] = ids
		}
	}
	return rows
}
