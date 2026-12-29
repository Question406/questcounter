package tracker

import (
	"regexp"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q boardTx) project(id int64) storage.Row { return q.One("SELECT * FROM project WHERE id=?", id) }
func (q boardTx) projects() []storage.Row {
	list := q.Rows("SELECT id,name,status,description,version,updated_at,icon,color FROM project ORDER BY id")
	for _, p := range list {
		counts := map[string]int64{}
		var total int64
		for _, c := range q.Rows("SELECT status,count(*) n FROM task WHERE project_id=? AND cancelled=0 GROUP BY status", p["id"]) {
			counts[c.Str("status")] = c.Num("n")
			total += c.Num("n")
		}
		p["counts"] = counts
		p["total"] = total
		p["hasBlocked"] = counts["BLOCKED"] > 0
		notes := q.Rows("SELECT * FROM project_knowledge WHERE project_id=? AND status='ACTIVE' AND kind='CONVENTION' AND progress_date<>'' ORDER BY progress_date DESC,id DESC LIMIT 1", p["id"])
		if len(notes) > 0 {
			p["latest"] = notes[0]
		}
	}
	return list
}

var (
	projectIcons = strings.Fields(command.ProjectIcons)
	projectColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

func (q boardTx) saveProject(op string, a command.Input) storage.Row {
	name := validation.Text(a.Name, 200)
	var description string
	if a.Description != nil {
		description = *a.Description
	}
	if a.Icon != nil {
		validation.Require(*a.Icon == "" || slices.Contains(projectIcons, *a.Icon), 422, "invalidProjectIcon")
	}
	if a.Color != nil {
		validation.Require(*a.Color == "" || projectColor.MatchString(*a.Color), 422, "invalidProjectColor")
	}
	norm := validation.Normalize(name)
	other := int64(0)
	if op == "update_project" {
		other = a.ProjectID
	}
	validation.Require(q.Number("SELECT COUNT(*) FROM project WHERE normalized_name=? AND id<>?", norm, other) == 0, 409, "duplicate")
	if op == "create_project" {
		id := q.Run(`INSERT INTO project(name,normalized_name,description,created_at,updated_at,icon,color)
			VALUES(?,?,?,?,?,coalesce(?,''),coalesce(lower(?),''))`, name, norm, description, storage.Now(), storage.Now(), a.Icon, a.Color)
		return q.project(id)
	}
	p := q.project(a.ProjectID)
	validation.Version(a.Version, p.Num("version"))
	validation.Require(p["status"] == "ACTIVE", 403, "archived")
	q.Run(`UPDATE project SET name=?,normalized_name=?,description=?,version=version+1,updated_at=?,
		icon=coalesce(?,icon),color=coalesce(lower(?),color) WHERE id=?`, name, norm, description, storage.Now(), a.Icon, a.Color, a.ProjectID)
	return q.project(a.ProjectID)
}

func (q boardTx) projectState(a command.Input) storage.Row {
	p := q.project(a.ProjectID)
	validation.Version(a.Version, p.Num("version"))
	validation.Require(a.Status == "ARCHIVED" || a.Status == "ACTIVE", 422, "transition")
	validation.Require(p.Str("status") != a.Status, 422, "transition")
	if a.Status == "ARCHIVED" {
		for _, r := range q.Rows("SELECT a.task_id,a.rule_id FROM task_alert a JOIN rule r ON r.id=a.rule_id WHERE r.project_id=? AND a.closed=0 AND a.person<>''", a.ProjectID) {
			reminders.StopAlerts(q.Tx, r.Num("taskId"), r.Num("ruleId"))
		}
		q.Run("UPDATE rule SET enabled=0,version=version+1 WHERE project_id=?", a.ProjectID)
		q.Run("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE status IN ('sending','pending') AND rule_id IN (SELECT id FROM rule WHERE project_id=?)", a.ProjectID)
	}
	q.Run("UPDATE project SET status=?,version=version+1,updated_at=? WHERE id=?", a.Status, storage.Now(), a.ProjectID)
	return q.project(a.ProjectID)
}

// Resolve a project once, including commands addressed by task ID or project name.
func (q boardTx) activeProject(a command.Input) storage.Row {
	pid := a.ProjectID
	if a.ProjectName != "" {
		found := q.One("SELECT id FROM project WHERE normalized_name=?", validation.Normalize(a.ProjectName)).Num("id")
		validation.Require(pid == 0 || pid == found, 422, "project")
		pid = found
	}
	if a.TaskID > 0 {
		owner := q.One("SELECT project_id FROM task WHERE id=?", a.TaskID).Num("projectId")
		validation.Require(pid == 0 || owner == pid, 404, "not_found")
		pid = owner
	}
	p := q.project(pid)
	validation.Require(p["status"] == "ACTIVE", 403, "archived")
	q.Run("UPDATE project SET updated_at=? WHERE id=?", storage.Now(), pid)
	return p
}
