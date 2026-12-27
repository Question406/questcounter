package tracker

import (
	"github.com/Question406/questcounter/internal/storage"
)

func (q query) project(id int64) storage.Row { return q.One("SELECT * FROM project WHERE id=?", id) }
func (q query) projects() []storage.Row {
	list := q.Rows("SELECT id,name,status,description,version,updated_at FROM project ORDER BY id")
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

func (q query) deps(pid int64) []storage.Row {
	return q.Rows("SELECT d.*,d.depends_on_task_id AS prerequisite_task_id,t.status AS prerequisite_status FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE t.project_id=? ORDER BY d.id", pid)
}

func (q query) board(pid int64) storage.Row {
	p := q.project(pid)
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

func (q query) detail(pid, id int64) storage.Row {
	t := q.One("SELECT * FROM task WHERE project_id=? AND id=?", pid, id)
	delete(t, "claimHash")
	t["checklist"] = q.Rows("SELECT id,title,checked FROM check_item WHERE task_id=? ORDER BY id", id)
	t["prerequisites"] = q.Rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE task_id=?", id)
	t["downstreamTasks"] = q.Rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.task_id WHERE d.depends_on_task_id=?", id)
	t["currentBlocker"] = nil
	t["completionEvidence"] = nil
	t["history"] = q.Rows("SELECT * FROM task_log WHERE task_id=? ORDER BY id", id)
	blocks := q.Rows("SELECT * FROM task_block_event WHERE task_id=? ORDER BY id", id)
	for _, b := range blocks {
		if b["id"] == t["currentBlockEventId"] {
			b["blockingTasks"] = q.Rows("SELECT t.id,t.title,t.status FROM task_block_dependency d JOIN task t ON t.id=d.blocking_task_id WHERE block_event_id=?", b["id"])
			t["currentBlocker"] = b
		}
		b["blocking"] = q.Rows("SELECT * FROM task_block_dependency WHERE block_event_id=?", b["id"])
	}
	t["blocks"] = blocks
	evidence := q.Rows("SELECT * FROM task_completion_evidence WHERE task_id=? ORDER BY id", id)
	for _, e := range evidence {
		e["verificationResults"] = q.Rows("SELECT * FROM task_completion_verification WHERE evidence_id=? ORDER BY id", e["id"])
		e["verifications"] = e["verificationResults"]
		if e["stage"] == "completion" {
			t["completionEvidence"] = e
		}
	}
	t["evidence"] = evidence
	t["acceptance"] = q.Rows("SELECT * FROM acceptance_event WHERE task_id=? ORDER BY id", id)
	return t
}
