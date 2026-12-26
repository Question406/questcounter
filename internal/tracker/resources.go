package tracker

import (
	"net/url"
	"slices"
	"strings"
	"unicode"
)

func installResources(q query) {
	q.exec(`CREATE TABLE resource(
 id INTEGER PRIMARY KEY AUTOINCREMENT,project_id INTEGER NOT NULL REFERENCES project,
 name TEXT NOT NULL,kind TEXT NOT NULL,url TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,
 version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);
 CREATE INDEX project_resources ON resource(project_id,pinned,id);`)
}

// The server stores references only. A directory is inert text, never a link
// or a filesystem operation. HTTP links may not contain inline credentials.
func reference(value string, directory bool) string {
	s := text(value, 4096)
	require(strings.IndexFunc(s, unicode.IsControl) < 0, 422, "badReference")
	if directory {
		return s
	}
	u, err := url.Parse(s)
	require(err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Hostname() != "" && u.User == nil && !strings.ContainsAny(s, " \\"), 422, "badReference")
	return s
}

func (q query) resource(pid int64, op string, a args) row {
	id := a.ResourceID
	if id != 0 || op != "save_resource" {
		r := q.one("SELECT * FROM resource WHERE id=? AND project_id=?", id, pid)
		version(a.Version, r.num("version"))
		if op == "delete_resource" {
			q.exec("DELETE FROM resource WHERE id=?", id)
			return row{"id": id}
		}
		if a.Pinned == nil {
			pinned := r.num("pinned") == 1
			a.Pinned = &pinned
		}
	}
	require(slices.Contains([]string{"github", "overleaf", "drive", "paper", "directory", "link"}, a.Kind), 422, "kind")
	name := text(a.Name, 160)
	addr := reference(a.URL, a.Kind == "directory")
	pinned := a.Pinned != nil && *a.Pinned
	if id == 0 {
		id = q.exec("INSERT INTO resource(project_id,name,kind,url,pinned,updated_at) VALUES(?,?,?,?,?,?)", pid, name, a.Kind, addr, pinned, now())
	} else {
		q.exec("UPDATE resource SET name=?,kind=?,url=?,pinned=?,updated_at=?,version=version+1 WHERE id=?", name, a.Kind, addr, pinned, now(), id)
	}
	return q.one("SELECT id,version FROM resource WHERE id=?", id)
}

func (q query) resources(pid int64) []row {
	return q.rows("SELECT * FROM resource WHERE project_id=? ORDER BY pinned DESC,updated_at DESC,id DESC", pid)
}
