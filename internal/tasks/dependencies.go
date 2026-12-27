package tasks

import (
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q Board) dependencies(pid, id int64, deps []int64) {
	q.Run("DELETE FROM task_dependency WHERE task_id=?", id)
	for _, pre := range deps {
		validation.Require(pre != id && q.Number("SELECT count(*) FROM task WHERE project_id=? AND id=? AND cancelled=0", pid, pre) == 1, 422, "dependency")
		q.Run("INSERT OR IGNORE INTO task_dependency(task_id,depends_on_task_id,created_at) VALUES(?,?,?)", id, pre, storage.Now())
	}
	validation.Require(q.Number("WITH RECURSIVE parents(id) AS (SELECT depends_on_task_id FROM task_dependency WHERE task_id=? UNION SELECT depends_on_task_id FROM task_dependency d JOIN parents ON d.task_id=parents.id) SELECT COUNT(*) FROM parents WHERE id=?", id, id) == 0, 422, "cycle")
}

func (q Board) deps(pid int64) []storage.Row {
	return q.Rows("SELECT d.*,d.depends_on_task_id AS prerequisite_task_id,t.status AS prerequisite_status FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE t.project_id=? ORDER BY d.id", pid)
}

// Dependencies returns the project graph with claim eligibility for each node.
func (q Board) Dependencies(pid int64) storage.Row {
	nodes := q.Rows("SELECT id,title,status,category,assignee FROM task WHERE project_id=? AND cancelled=0", pid)
	edges := q.deps(pid)
	waiting := map[int64]bool{}
	for _, d := range edges {
		if d["prerequisiteStatus"] != "DONE" {
			waiting[d.Num("taskId")] = true
		}
	}
	for _, n := range nodes {
		n["claimable"] = n["status"] == "TODO" && !waiting[n.Num("id")]
	}
	return storage.Row{"edges": edges, "nodes": nodes}
}
