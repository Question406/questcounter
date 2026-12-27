package tasks

import (
	"slices"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q Board) views(pid int64) []storage.Row {
	return q.Rows("SELECT id,name,filter,version FROM saved_view WHERE project_id=? ORDER BY name,id", pid)
}

// SaveView creates, changes or removes a saved filter on an active project.
func (q Board) SaveView(op string, a command.Input) storage.Row {
	id, pid := a.ViewID, a.ProjectID
	validation.Require(q.One("SELECT status FROM project WHERE id=?", pid)["status"] == "ACTIVE", 403, "archived")
	if id != 0 || op == "delete_view" {
		r := q.One("SELECT version FROM saved_view WHERE id=? AND project_id=?", id, pid)
		validation.Version(a.ExpectedVersion, r.Num("version"))
		if op == "delete_view" {
			q.Run("DELETE FROM saved_view WHERE id=?", id)
			return storage.Row{"id": id}
		}
	}
	v := a.View
	name := validation.Text(a.Name, 60)
	validation.Require(q.Number("SELECT count(*) FROM saved_view WHERE project_id=? AND name=? AND id<>?", pid, name, id) == 0, 409, "duplicate")
	validation.Require(v != nil && len(v.Search) <= 4096 && len(v.Owner) <= 1024 && len(v.Category) <= 256 && slices.Contains([]string{"", "TODO", "IN_PROGRESS", "BLOCKED", "DONE"}, v.Status) && slices.Contains([]string{"", "due", "planDate", "title", "recent", "priority"}, v.Sort), 422, "invalid_text")
	if id == 0 {
		id = q.Run("INSERT INTO saved_view(project_id,name,filter) VALUES(?,?,?)", pid, name, storage.JSON(v))
	} else {
		q.Run("UPDATE saved_view SET name=?,filter=?,version=version+1 WHERE id=?", name, storage.JSON(v), id)
	}
	return q.One("SELECT * FROM saved_view WHERE id=?", id)
}
