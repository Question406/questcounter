package research

import (
	"net/url"
	"slices"
	"strings"
	"unicode"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// The server stores references only. A directory is inert text, never a link
// or a filesystem operation. HTTP links may not contain inline credentials.
func reference(value string, directory bool) string {
	s := validation.Text(value, 4096)
	validation.Require(strings.IndexFunc(s, unicode.IsControl) < 0, 422, "badReference")
	if directory {
		return s
	}
	u, err := url.Parse(s)
	validation.Require(err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Hostname() != "" && u.User == nil && !strings.ContainsAny(s, " \\"), 422, "badReference")
	return s
}

// SaveResource applies a creation, edit or deletion to a project reference.
func SaveResource(q storage.Tx, pid int64, op string, a command.Input) storage.Row {
	id := a.ResourceID
	if id != 0 || op != "save_resource" {
		r := q.One("SELECT * FROM resource WHERE id=? AND project_id=?", id, pid)
		validation.Version(a.Version, r.Num("version"))
		if op == "delete_resource" {
			q.Run("DELETE FROM resource WHERE id=?", id)
			return storage.Row{"id": id}
		}
		if a.Pinned == nil {
			pinned := r.Num("pinned") == 1
			a.Pinned = &pinned
		}
	}
	validation.Require(slices.Contains([]string{"github", "overleaf", "drive", "paper", "directory", "link"}, a.Kind), 422, "kind")
	name := validation.Text(a.Name, 160)
	addr := reference(a.URL, a.Kind == "directory")
	pinned := a.Pinned != nil && *a.Pinned
	if id == 0 {
		id = q.Run("INSERT INTO resource(project_id,name,kind,url,pinned,updated_at) VALUES(?,?,?,?,?,?)", pid, name, a.Kind, addr, pinned, storage.Now())
	} else {
		q.Run("UPDATE resource SET name=?,kind=?,url=?,pinned=?,updated_at=?,version=version+1 WHERE id=?", name, a.Kind, addr, pinned, storage.Now(), id)
	}
	return q.One("SELECT id,version FROM resource WHERE id=?", id)
}

// Resources lists pinned references first, then orders by most recent edit.
func Resources(q storage.Tx, pid int64) []storage.Row {
	return q.Rows("SELECT * FROM resource WHERE project_id=? ORDER BY pinned DESC,updated_at DESC,id DESC", pid)
}
