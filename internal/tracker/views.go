package tracker

import "slices"

func installViews(q query) {
	q.exec(`CREATE TABLE saved_view(id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES project,
 name TEXT NOT NULL COLLATE NOCASE, filter TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,UNIQUE(project_id,name))`)
}

type boardFilter struct {
	Search   string `json:"search"`
	Category string `json:"category"`
	Owner    string `json:"owner"`
	Status   string `json:"status"`
	Body     bool   `json:"body"`
	Sort     string `json:"sort"`
}

func (q query) views(pid int64) []row {
	return q.rows("SELECT id,name,filter,version FROM saved_view WHERE project_id=? ORDER BY name,id", pid)
}
func (q query) saveView(op string, a args) row {
	id, pid := a.ViewID, a.ProjectID
	require(q.project(pid)["status"] == "ACTIVE", 403, "archived")
	if id != 0 || op == "delete_view" {
		r := q.one("SELECT version FROM saved_view WHERE id=? AND project_id=?", id, pid)
		version(a.ExpectedVersion, r.num("version"))
		if op == "delete_view" {
			q.exec("DELETE FROM saved_view WHERE id=?", id)
			return row{"id": id}
		}
	}
	v := a.View
	name := text(a.Name, 60)
	require(q.number("SELECT count(*) FROM saved_view WHERE project_id=? AND name=? AND id<>?", pid, name, id) == 0, 409, "duplicate")
	require(v != nil && len(v.Search) <= 4096 && len(v.Owner) <= 1024 && len(v.Category) <= 256 && slices.Contains([]string{"", "TODO", "IN_PROGRESS", "BLOCKED", "DONE"}, v.Status) && slices.Contains([]string{"", "due", "planDate", "title", "recent", "priority"}, v.Sort), 422, "invalid_text")
	if id == 0 {
		id = q.exec("INSERT INTO saved_view(project_id,name,filter) VALUES(?,?,?)", pid, name, encode(v))
	} else {
		q.exec("UPDATE saved_view SET name=?,filter=?,version=version+1 WHERE id=?", name, encode(v), id)
	}
	return q.one("SELECT * FROM saved_view WHERE id=?", id)
}
