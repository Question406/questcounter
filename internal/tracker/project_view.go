package tracker

import (
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/storage"
)

// ProjectView binds all lookups to a project verified in the current view.
type ProjectView struct {
	q       query
	pid     int64
	project storage.Row
}

func (v View) Project(pid int64) ProjectView {
	return ProjectView{q: v.q, pid: pid, project: v.q.project(pid)}
}

func (v ProjectView) Timeline(zone string) []storage.Row {
	return reports.Timeline(v.q.Tx, v.pid, reports.ViewerZone(zone))
}

func (v ProjectView) Experiments() []storage.Row       { return research.Experiments(v.q.Tx, v.pid) }
func (v ProjectView) Revisions(id int64) []storage.Row { return research.Revisions(v.q.Tx, v.pid, id) }
func (v ProjectView) Resources() []storage.Row         { return research.Resources(v.q.Tx, v.pid) }
func (v ProjectView) Board() storage.Row               { return v.q.board(v.pid) }
func (v ProjectView) Reminders() storage.Row           { return reminders.List(v.q.Tx, v.pid) }
func (v ProjectView) Task(id int64) storage.Row        { return v.q.taskDetail(v.project, id) }
func (v ProjectView) Dependencies() storage.Row {
	q, pid := v.q, v.pid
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

func (v ProjectView) Entry(id int64) storage.Row {
	return v.q.One("SELECT * FROM project_knowledge WHERE project_id=? AND id=?", v.pid, id)
}

func (v ProjectView) Knowledge(status, term string, limit int64) []storage.Row {
	if status == "" {
		status = "ACTIVE"
	}
	if limit == 0 {
		limit = 100
	}
	return v.q.Rows("SELECT *,substr(content,1,200) AS summary FROM project_knowledge WHERE project_id=? AND status=? AND instr(lower(title||content),lower(?))>0 ORDER BY id DESC LIMIT ?", v.pid, status, term, limit)
}
