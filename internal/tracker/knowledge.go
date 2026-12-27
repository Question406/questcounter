package tracker

import (
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q boardTx) saveKnowledge(pid int64, op string, a command.Input) storage.Row {
	validation.Require(slices.Contains([]string{"DECISION", "CONVENTION", "PITFALL", "TROUBLESHOOTING"}, a.Kind), 422, "kind")
	if a.SourceTaskID != nil {
		q.One("SELECT id FROM task WHERE project_id=? AND id=?", pid, *a.SourceTaskID)
	}
	if op == "update_draft" {
		n := q.One("SELECT revision FROM project_knowledge WHERE project_id=? AND id=? AND status='DRAFT'", pid, a.KnowledgeID)
		validation.Version(&a.ExpectedRevision, n.Num("revision"))
		q.Run("UPDATE project_knowledge SET kind=?,title=?,content=?,source_task_id=?,revision=revision+1 WHERE id=?", a.Kind, validation.Text(a.Title, 200), validation.Text(a.Content, 80000), a.SourceTaskID, a.KnowledgeID)
		q.progressFields(pid, a.KnowledgeID, a)
		return q.One("SELECT * FROM project_knowledge WHERE id=?", a.KnowledgeID)
	}
	if a.CreatedBy == "" {
		a.CreatedBy = "owner"
	}
	id := q.Run("INSERT INTO project_knowledge(project_id,kind,title,content,tags,source_task_id,source_commit,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)", pid, a.Kind, validation.Text(a.Title, 200), validation.Text(a.Content, 80000), strings.Join(a.Tags, ","), a.SourceTaskID, a.SourceCommit, a.CreatedBy, storage.Now())
	q.progressFields(pid, id, a)
	return q.One("SELECT * FROM project_knowledge WHERE id=?", id)
}

func (q boardTx) reviewKnowledge(pid int64, a command.Input) storage.Row {
	k := q.One("SELECT * FROM project_knowledge WHERE id=? AND project_id=?", a.KnowledgeID, pid)
	validation.Version(&a.ExpectedRevision, k.Num("revision"))
	validation.Require(a.Status == "ACTIVE" && k["status"] == "DRAFT" || a.Status == "DEPRECATED" && k["status"] != "DEPRECATED", 422, "transition")
	if a.Status == "ACTIVE" {
		q.Run("UPDATE project_knowledge SET published_at=? WHERE id=?", storage.Now(), a.KnowledgeID)
		validation.Require(!originalTemplate(k.Str("content"), q.policy.DefaultAssignee), 422, "emptyTemplate")
		if k["supersedes"] != nil {
			n := q.Affected("UPDATE project_knowledge SET status='DEPRECATED',revision=revision+1 WHERE id=? AND project_id=? AND status='ACTIVE'", k["supersedes"], pid)
			validation.Require(n == 1, 409, "conflict")
		}
	}
	q.Run("UPDATE project_knowledge SET status=?,revision=revision+1 WHERE id=?", a.Status, a.KnowledgeID)
	return q.One("SELECT * FROM project_knowledge WHERE id=?", a.KnowledgeID)
}
