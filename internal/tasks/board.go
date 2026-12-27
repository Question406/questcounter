// Package tasks owns the task board, its workflow and personal planning.
package tasks

import (
	"maps"
	"slices"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Board operates in the caller's transaction with host-provided assignment policy.
type Board struct {
	storage.Tx
	DefaultAssignee, SharedDetailsOwner string
}

// Snapshot fills the board columns without modifying the supplied project.
func (q Board) Snapshot(project storage.Row) storage.Row {
	pid := project.Num("id")
	p := maps.Clone(project)
	delete(p, "normalizedName")
	cols := map[string][]storage.Row{"TODO": {}, "IN_PROGRESS": {}, "BLOCKED": {}, "DONE": {}}
	deps, waiting := map[int64][]int64{}, map[int64][]int64{}
	for _, d := range q.deps(pid) {
		id, pre := d.Num("taskId"), d.Num("dependsOnTaskId")
		deps[id] = append(deps[id], pre)
		if d["prerequisiteStatus"] != "DONE" {
			waiting[id] = append(waiting[id], pre)
		}
	}
	for _, t := range q.Rows("SELECT t.*,"+checkCounts+",b.detail AS blocked_reason FROM task t LEFT JOIN task_block_event b ON t.current_block_event_id=b.id WHERE t.project_id=? AND t.cancelled=0 ORDER BY t.position,t.id", pid) {
		delete(t, "claimHash")
		id := t.Num("id")
		t["prerequisites"] = append([]int64{}, deps[id]...)
		t["waitingFor"] = append([]int64{}, waiting[id]...)
		s := t.Str("status")
		cols[s] = append(cols[s], t)
	}
	p["cancelled"] = q.Rows("SELECT id,title,version FROM task WHERE project_id=? AND cancelled=1", pid)
	p["columns"] = cols
	p["views"] = q.views(pid)
	p["metadataEditing"] = p["status"] == "ACTIVE"
	return p
}

func (q Board) bump(pid int64) {
	q.Run("UPDATE project SET board_version=board_version+1 WHERE id=?", pid)
}

// The anchor is a visible neighbor. Remove only the dragged row from the full
// order, then splice next to the anchor. No filtered-out pair can be inverted.
func (q Board) place(pid, id int64, target string, a command.Input) {
	validation.Require(a.BeforeID == nil || a.AfterID == nil, 422, "anchor")
	list := q.Rows("SELECT id FROM task WHERE project_id=? AND status=? AND id<>? ORDER BY position,id", pid, target, id)
	index := len(list)
	if a.BeforeID != nil || a.AfterID != nil {
		anchor := a.BeforeID
		if anchor == nil {
			anchor = a.AfterID
		}
		index = slices.IndexFunc(list, func(r storage.Row) bool { return r.Num("id") == *anchor })
		validation.Require(index >= 0, 409, "conflict")
		if a.AfterID != nil {
			index++
		}
	}
	list = slices.Insert(list, index, storage.Row{"id": id})
	for i, r := range list {
		q.Run("UPDATE task SET position=? WHERE id=? AND position<>?", i, r["id"], i)
	}
	q.bump(pid)
}
