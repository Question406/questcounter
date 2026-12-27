package tracker

import (
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/storage"
)

// ProjectView binds all lookups to a project verified in the current view.
type ProjectView struct {
	q       boardTx
	pid     int64
	project storage.Row
}

// Project verifies that a project exists before binding its queries to this view.
func (v View) Project(pid int64) ProjectView {
	return ProjectView{q: v.q, pid: pid, project: v.q.project(pid)}
}

// Timeline combines task, knowledge and research events in the viewer's time zone.
func (v ProjectView) Timeline(zone string) []storage.Row {
	return reports.Timeline(v.q.Tx, v.pid, reports.ViewerZone(zone))
}

// Experiments lists the project's active and archived runs.
func (v ProjectView) Experiments() []storage.Row { return research.Experiments(v.q.Tx, v.pid) }

// Revisions returns the history of one experiment in this project.
func (v ProjectView) Revisions(id int64) []storage.Row { return research.Revisions(v.q.Tx, v.pid, id) }

// Resources lists project references with pinned entries first.
func (v ProjectView) Resources() []storage.Row { return research.Resources(v.q.Tx, v.pid) }

// Board returns task columns, dependencies and saved views.
func (v ProjectView) Board() storage.Row { return v.q.tasks().Snapshot(v.project) }

// Reminders returns rules and delivery history with destination URLs removed.
func (v ProjectView) Reminders() storage.Row { return reminders.List(v.q.Tx, v.pid) }

// Task returns a task and its evidence in the current project.
func (v ProjectView) Task(id int64) storage.Row { return v.q.tasks().Detail(v.project, id) }

// Dependencies returns the project's task graph.
func (v ProjectView) Dependencies() storage.Row { return v.q.tasks().Dependencies(v.pid) }

// Entry retrieves a knowledge record by its project and entry IDs.
func (v ProjectView) Entry(id int64) storage.Row {
	return v.q.One("SELECT * FROM project_knowledge WHERE project_id=? AND id=?", v.pid, id)
}

// Knowledge searches entries, defaulting to the 100 most recent active records.
func (v ProjectView) Knowledge(status, term string, limit int64) []storage.Row {
	if status == "" {
		status = "ACTIVE"
	}
	if limit == 0 {
		limit = 100
	}
	return v.q.Rows("SELECT *,substr(content,1,200) AS summary FROM project_knowledge WHERE project_id=? AND status=? AND instr(lower(title||content),lower(?))>0 ORDER BY id DESC LIMIT ?", v.pid, status, term, limit)
}
