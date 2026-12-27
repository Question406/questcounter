package tasks

import (
	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/validation"
)

// UndoCreation cancels a task only if it acquired no live deadline reminders.
func (q Board) UndoCreation(id int64) {
	t := q.One("SELECT * FROM task WHERE id=?", id)
	validation.Require(q.Number("SELECT count(*) FROM rule WHERE archived=0 AND json_extract(spec,'$.taskId')=?", id) == 0, 409, "conflict")
	q.taskAction(t.Num("projectId"), t, "cancel_task", command.Input{TaskID: id, Version: new(t.Num("version"))})
}

// RecordUndo updates history and invalidates stale board ordering.
func (q Board) RecordUndo(id int64) {
	t := q.One("SELECT project_id,status FROM task WHERE id=?", id)
	q.audit(id, t.Str("status"), t.Str("status"), "undo")
	q.bump(t.Num("projectId"))
}
