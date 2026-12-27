package tracker

import (
	"crypto/rand"
	"crypto/sha256"
	"fmt"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

type taskInput struct {
	Title, Description, Category string
	Assignee                     *string
	Due                          string
	DependsOnTaskIds             []int64
	DependsOnIndexes             []int
}

type verification struct{ Name, Result, Detail string }
type args struct {
	ReplaceAlerts bool         `json:",omitempty"`
	UndoKey       string       `json:",omitempty"`
	ViewID        int64        `json:",omitempty"`
	View          *boardFilter `json:",omitempty"`

	DraftKey string `json:",omitempty"`

	Selection    []selectedTask   `json:",omitempty"`
	Plan         *string          `json:",omitempty"`
	ExperimentID int64            `json:",omitempty"`
	Experiment   *experimentInput `json:",omitempty"`
	ResourceID   int64            `json:",omitempty"`
	PlanDate     string           `json:",omitempty"`
	Pinned       *bool            `json:",omitempty"`
	ItemID       int64            `json:",omitempty"`
	Checked      *bool            `json:",omitempty"`
	Person       string           `json:",omitempty"`
	FirstAt      string           `json:",omitempty"`
	Timezone     string           `json:",omitempty"`
	// Server policy is not part of the client request or creation receipt.
	defaultAssignee                                                                string
	sharedDetailsOwner                                                             string
	FutureOnly                                                                     bool
	ProgressDate                                                                   string
	Supersedes                                                                     *int64
	RestoreRules                                                                   bool
	TaskVersion                                                                    *int64
	ReviewDate                                                                     string
	ChannelID, Attempts                                                            int64
	URL                                                                            string
	Archived                                                                       bool
	Minutes                                                                        int
	DeliveryIDs                                                                    []int64
	RequestID                                                                      string
	ProjectID, TaskID, KnowledgeID, ExpectedRevision, RuleID, DeliveryID           int64
	ProjectName, Name, Title, Kind, Content, CreatedBy, SourceCommit               string
	Description, Category, Assignee, Due                                           *string
	SourceTaskID                                                                   *int64
	Tags                                                                           []string
	Tasks                                                                          []taskInput
	PrerequisiteTaskIDs, BlockingTaskIDs                                           []int64
	Status, Note, ClaimToken, Detail, ReasonType, Summary, ChangedFiles, CommitRef string
	VerificationResults                                                            []verification
	ExpectedVersion, Version, BoardVersion, BeforeID, AfterID                      *int64
	Rule                                                                           *schedule.Spec
	Enabled                                                                        bool
}

var operations = map[string]string{
	"save_view":   "projectId, name, view: {search,status,category,owner,body,sort}, viewId and expectedVersion for edits",
	"delete_view": "projectId, viewId, expectedVersion",

	"sync_draft": "draftKey, content (editor JSON, empty to discard), expectedVersion",

	"batch_tasks":            "projectId, selection: [{id,version,claimToken?}], plan?, due?, category?, firstAt? with timezone (add an inbox reminder to each task), replaceAlerts? with each selected task’s pending alerts: [{id,version}] in ascending ID order",
	"save_weekly":            "projectId? (omit for all), progressDate (end day), content, expectedVersion (0 for a new draft)",
	"save_experiment":        "projectId, title, sourceTaskId?, experiment: {day, hypothesis, configuration?, baseline?, metrics?, criteria?, results?, gpu?, gpuHours?, wandb?, conclusion?, nextStep?}, experimentId + expectedVersion for edits, requestId? for creation",
	"archive_experiment":     "projectId, experimentId, expectedVersion, archived",
	"save_resource":          "projectId, name, kind (github, overleaf, drive, paper, directory, link), url, pinned?, resourceId + expectedVersion for edits, requestId? for creation",
	"delete_resource":        "projectId, resourceId, expectedVersion",
	"create_project":         "name, description?",
	"update_project":         "projectId, version, name, description",
	"create_tasks":           "projectId, tasks: [{title, description?, category?, due?, assignee?, dependsOnIndexes?: [1-based], dependsOnTaskIds?: [id]}]",
	"quick_add":              "projectId, title, planDate?, firstAt? (local YYYY-MM-DDTHH:mm with timezone), requestId?",
	"save_followup":          "taskId, expectedVersion, person, title, firstAt (local YYYY-MM-DDTHH:mm), timezone, ruleId? to replace",
	"resolve_followup":       "taskId, expectedVersion, ruleId",
	"plan_task":              "taskId, expectedVersion, planDate (YYYY-MM-DD or empty), pinned?, beforeId? or afterId?",
	"save_check_item":        "taskId, expectedVersion, title for a new item, itemId? with checked? or title?",
	"delete_check_item":      "taskId, expectedVersion, itemId",
	"prioritize_task":        "taskId, expectedVersion",
	"check_claim":            "taskId (claim auto)",
	"handoff_task":           "taskId, expectedVersion, assignee, note",
	"cancel_task":            "taskId, expectedVersion",
	"restore_task":           "taskId, expectedVersion, restoreRules?",
	"claim_next_task":        "projectName or projectId, category, assignee (optional with a server default)",
	"claim_task":             "taskId, expectedVersion, assignee (optional with a matching server default)",
	"update_task_details":    "taskId, expectedVersion, title?, description?, category?, assignee?, due?, prerequisiteTaskIds?",
	"set_task_dependencies":  "taskId, expectedVersion, prerequisiteTaskIds",
	"move_task":              "projectId, taskId, version, boardVersion, status, beforeId? or afterId?, assignee? (claim), detail? (block), summary? + verificationResults? (finish)",
	"update_task_status":     "taskId, status, note?, expectedVersion?, restoreRules? (claim auto)",
	"reset_task_claim":       "taskId, note, expectedVersion?",
	"block_task":             "taskId, reasonType, detail, blockingTaskIds?, reviewDate?, expectedVersion?",
	"report_implementation":  "taskId, summary, verificationResults: [{name,result,detail?}], changedFiles?, commitRef?, expectedVersion?",
	"complete_task":          "taskId, summary, verificationResults: [{name,result,detail?}], changedFiles?, commitRef?, expectedVersion?",
	"project_state":          "projectId, version, status: ACTIVE or ARCHIVED",
	"update_draft":           "projectId, knowledgeId, expectedRevision, kind, title, content, progressDate?, reviewDate?, sourceTaskId?, supersedes?",
	"submit_knowledge_draft": "projectName or projectId, kind, title, content, progressDate?, reviewDate?, supersedes?, tags?, sourceTaskId?, sourceCommit?, createdBy?",
	"review_knowledge":       "projectName or projectId, knowledgeId, expectedRevision, status: ACTIVE or DEPRECATED",
	"save_rule":              "projectId, ruleId? + version?, enabled, taskVersion?, futureOnly?, rule: {title,firstAt,frequency,interval,weekdays,localTime,timezone,align,board,channelIds?,webhooks?,taskId?,beforeDays?}",
	"save_channel":           "name, url?, enabled, channelId? + version?",
	"test_channel":           "channelId, version",
	"save_defaults":          "projectId, version, rule: {board,channelIds}",
	"rule_state":             "projectId, ruleId, version, enabled, archived",
	"delivery_action":        "projectId, deliveryId, attempts, status: retry or cancel",
	"snooze":                 "deliveryId, minutes",
	"read_all":               "deliveryIds",
	"preview_rule":           "rule: {firstAt,frequency,localTime,interval,weekdays,timezone,align}",
	"read_delivery":          "projectId, deliveryId",
}

func ptr(s *string) string {
	if s != nil {
		return *s
	}
	return ""
}

func category(s string) string {
	if s == "" {
		return "OTHER"
	}
	return validation.Text(s, 30)
}

func hash(token string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(token))) }
func (q query) audit(id int64, from, to, note string) {
	q.Run("INSERT INTO task_log(task_id,from_status,to_status,note,created_at) VALUES(?,?,?,?,?)", id, from, to, note, storage.Now())
}

// A personal board can let its clients maintain a named owner's task details.
// The name scopes the records, not the client. It never grants a claim.
func sharesTaskDetails(t storage.Row, owner string) bool {
	return owner != "" && t.Str("assignee") == owner && t.Num("cancelled") == 0 &&
		(t["status"] == "IN_PROGRESS" || t["status"] == "BLOCKED")
}

func (q query) execute(op string, a args, localHooks bool) storage.Row {
	_, ok := operations[op]
	validation.Require(ok, 404, "tool")
	switch op {
	case "sync_draft":
		return q.syncDraft(a)
	case "save_view", "delete_view":
		return q.saveView(op, a)
	case "save_weekly":
		return q.saveWeekly(a)
	case "project_state":
		return q.projectState(a)
	case "save_channel":
		return q.saveChannel(a, localHooks)
	case "read_all":
		for _, id := range a.DeliveryIDs {
			q.Run("UPDATE delivery SET seen=1 WHERE id=? AND target='board' AND status='sent' AND snooze_until IS NULL", id)
		}
		return storage.Row{"ok": true}
	case "snooze":
		validation.Require(a.Minutes > 0 && a.Minutes <= 10080, 422, "date")
		q.Run("UPDATE delivery SET snooze_until=unixepoch()+?,seen=0 WHERE id=? AND target='board' AND status='sent'", 60*a.Minutes, a.DeliveryID)
		return storage.Row{"ok": true}
	case "read_delivery":
		q.Run("UPDATE delivery SET seen=1,snooze_until=NULL WHERE id=? AND target='board' AND status='sent' AND rule_id IN (SELECT id FROM rule WHERE project_id=?)", a.DeliveryID, a.ProjectID)
		return storage.Row{"ok": true}
	}
	if op == "create_project" || op == "update_project" {
		name := validation.Text(a.Name, 200)
		norm := validation.Normalize(name)
		other := int64(0)
		if op == "update_project" {
			other = a.ProjectID
		}
		validation.Require(q.Number("SELECT COUNT(*) FROM project WHERE normalized_name=? AND id<>?", norm, other) == 0, 409, "duplicate")
		if op == "create_project" {
			id := q.Run("INSERT INTO project(name,normalized_name,description,created_at,updated_at) VALUES(?,?,?,?,?)", name, norm, ptr(a.Description), storage.Now(), storage.Now())
			return q.project(id)
		}
		p := q.project(a.ProjectID)
		validation.Version(a.Version, p.Num("version"))
		validation.Require(p["status"] == "ACTIVE", 403, "archived")
		q.Run("UPDATE project SET name=?,normalized_name=?,description=?,version=version+1,updated_at=? WHERE id=?", name, norm, ptr(a.Description), storage.Now(), a.ProjectID)
		return q.project(a.ProjectID)
	}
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
	if a.Version == nil {
		a.Version = a.ExpectedVersion
	}
	switch op {
	case "batch_tasks":
		return q.batch(pid, a)
	case "save_experiment", "archive_experiment":
		return q.saveExperiment(pid, op, a)
	case "save_resource", "delete_resource":
		return q.resource(pid, op, a)
	case "quick_add":
		return q.quickAdd(pid, a)
	case "create_tasks":
		validation.Require(len(a.Tasks) > 0, 422, "empty_tasks")
		maxOrder := q.Number("SELECT coalesce(max(sort_order),0) FROM task WHERE project_id=?", pid)
		pos := q.Number("SELECT coalesce(max(position),0) FROM task WHERE project_id=? AND status='TODO'", pid)
		ids := make([]int64, len(a.Tasks))
		for i, t := range a.Tasks {
			owner := a.defaultAssignee
			if t.Assignee != nil {
				owner = *t.Assignee
			}
			ids[i] = q.Run("INSERT INTO task(project_id,title,description,status,category,sort_order,position,assignee,planned_owner,due,created_at,updated_at) VALUES(?,?,?,'TODO',?,?,?,?,?,?,?,?)", pid, validation.Text(t.Title, 300), t.Description, category(t.Category), maxOrder+int64(i)+1, pos+int64(i)+1, owner, owner, validation.Date(t.Due), storage.Now(), storage.Now())
			q.audit(ids[i], "", "TODO", "create_tasks")
		}
		for i, t := range a.Tasks {
			deps := t.DependsOnTaskIds
			for _, idx := range t.DependsOnIndexes {
				validation.Require(idx >= 1 && idx <= len(ids), 422, "dependency")
				deps = append(deps, ids[idx-1])
			}
			q.dependencies(pid, ids[i], deps)
		}
		q.bump(pid)
		return storage.Row{"ids": ids}
	case "submit_knowledge_draft", "update_draft":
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
	case "review_knowledge":
		k := q.One("SELECT * FROM project_knowledge WHERE id=? AND project_id=?", a.KnowledgeID, pid)
		validation.Version(&a.ExpectedRevision, k.Num("revision"))
		validation.Require(a.Status == "ACTIVE" && k["status"] == "DRAFT" || a.Status == "DEPRECATED" && k["status"] != "DEPRECATED", 422, "transition")
		if a.Status == "ACTIVE" {
			q.Run("UPDATE project_knowledge SET published_at=? WHERE id=?", storage.Now(), a.KnowledgeID)
			validation.Require(!originalTemplate(k.Str("content"), a.defaultAssignee), 422, "emptyTemplate")
			if k["supersedes"] != nil {
				n := q.Affected("UPDATE project_knowledge SET status='DEPRECATED',revision=revision+1 WHERE id=? AND project_id=? AND status='ACTIVE'", k["supersedes"], pid)
				validation.Require(n == 1, 409, "conflict")
			}
		}
		q.Run("UPDATE project_knowledge SET status=?,revision=revision+1 WHERE id=?", a.Status, a.KnowledgeID)
		return q.One("SELECT * FROM project_knowledge WHERE id=?", a.KnowledgeID)
	case "save_rule":
		return q.saveRule(pid, a, localHooks)
	case "save_defaults":
		validation.Version(a.Version, p.Num("defaultsVersion"))
		validation.Require(a.Rule != nil, 422, "rule")
		targets := schedule.Spec{Board: a.Rule.Board, ChannelIDs: a.Rule.ChannelIDs}
		q.validateChannels(&targets, schedule.Spec{}, localHooks)
		q.Run("UPDATE project SET defaults=?,defaults_version=defaults_version+1 WHERE id=?", storage.JSON(storage.Row{"board": targets.Board, "channelIds": targets.ChannelIDs}), pid)
		return storage.Row{"ok": true}
	case "rule_state":
		return q.ruleState(pid, a)
	case "delivery_action":
		return q.deliveryAction(pid, a)
	case "claim_next_task":
		if a.Assignee == nil {
			a.Assignee = &a.defaultAssignee
		}
		candidates := q.Rows("SELECT id FROM task t WHERE project_id=? AND status='TODO' AND cancelled=0 AND category=? AND (planned_owner='' OR planned_owner=?) AND NOT EXISTS(SELECT 1 FROM task_dependency d JOIN task p ON p.id=d.depends_on_task_id WHERE d.task_id=t.id AND p.status<>'DONE') ORDER BY sort_order,id LIMIT 1", pid, validation.Text(ptr(a.Category), 30), validation.Text(ptr(a.Assignee), 60))
		validation.Require(len(candidates) > 0, 409, "no_candidate")
		a.TaskID = candidates[0].Num("id")
	}
	t := q.One("SELECT * FROM task WHERE project_id=? AND id=?", pid, a.TaskID)
	validation.Require(t.Num("cancelled") == 0 || op == "restore_task", 409, "locked")
	switch op {
	case "plan_task", "save_check_item", "delete_check_item", "save_followup", "resolve_followup":
		return q.organize(t, op, a)
	case "handoff_task", "prioritize_task", "cancel_task", "restore_task":
		return q.taskAction(pid, t, op, a)
	}
	if a.Version != nil || slices.Contains([]string{"move_task", "claim_task", "update_task_details", "set_task_dependencies"}, op) {
		validation.Version(a.Version, t.Num("version"))
	}
	if op == "move_task" {
		validation.Version(a.BoardVersion, p.Num("boardVersion"))
	}
	if op == "update_task_details" || op == "set_task_dependencies" {
		oldDue := t.Str("due")
		claimed := a.ClaimToken != "" && t.Str("claimHash") == hash(a.ClaimToken)
		// The holder of a blocked task keeps the full editor.
		limited := t["status"] == "BLOCKED" && a.sharedDetailsOwner != "" && !claimed
		if t["status"] == "IN_PROGRESS" || limited {
			validation.Require(op == "update_task_details" && a.Title == "" && a.Assignee == nil && a.Category == nil && a.PrerequisiteTaskIDs == nil, 409, "locked")
			validation.Require(claimed || sharesTaskDetails(t, a.sharedDetailsOwner), 403, "claim")
		} else {
			validation.Require(t["status"] == "TODO" || t["status"] == "BLOCKED", 409, "locked")
		}
		if op == "set_task_dependencies" {
			validation.Require(a.PrerequisiteTaskIDs != nil, 422, "dependency")
		}
		if a.PrerequisiteTaskIDs != nil {
			q.dependencies(pid, a.TaskID, a.PrerequisiteTaskIDs)
		}
		if a.Title != "" {
			t["title"] = validation.Text(a.Title, 300)
		}
		if a.Description != nil {
			t["description"] = *a.Description
		}
		if a.Category != nil {
			t["category"] = category(*a.Category)
		}
		if a.Due != nil {
			t["due"] = validation.Date(*a.Due)
		}
		if a.Assignee != nil {
			validation.Require(t["status"] == "TODO" || t.Str("assignee") == *a.Assignee, 409, "locked")
			t["assignee"] = *a.Assignee
			if t["status"] == "TODO" {
				q.Run("UPDATE task SET planned_owner=? WHERE id=?", *a.Assignee, a.TaskID)
			}
		}
		q.Run("UPDATE task SET title=?,description=?,category=?,due=?,assignee=?,version=version+1,updated_at=? WHERE id=?", t["title"], t["description"], t["category"], t["due"], t["assignee"], storage.Now(), a.TaskID)
		if oldDue != t.Str("due") {
			q.syncDue(a.TaskID, false, a.RestoreRules)
		}
		q.audit(a.TaskID, t.Str("status"), t.Str("status"), op)
		return q.detail(pid, a.TaskID)
	}
	return q.move(pid, t, op, a)
}

func (q query) bump(pid int64) {
	q.Run("UPDATE project SET board_version=board_version+1 WHERE id=?", pid)
}

func (q query) dependencies(pid, id int64, deps []int64) {
	q.Run("DELETE FROM task_dependency WHERE task_id=?", id)
	for _, pre := range deps {
		validation.Require(pre != id && q.Number("SELECT count(*) FROM task WHERE project_id=? AND id=? AND cancelled=0", pid, pre) == 1, 422, "dependency")
		q.Run("INSERT OR IGNORE INTO task_dependency(task_id,depends_on_task_id,created_at) VALUES(?,?,?)", id, pre, storage.Now())
	}
	validation.Require(q.Number("WITH RECURSIVE parents(id) AS (SELECT depends_on_task_id FROM task_dependency WHERE task_id=? UNION SELECT depends_on_task_id FROM task_dependency d JOIN parents ON d.task_id=parents.id) SELECT COUNT(*) FROM parents WHERE id=?", id, id) == 0, 422, "cycle")
}

// The anchor is a visible neighbor. Remove only the dragged row from the full
// order, then splice next to the anchor. No filtered-out pair can be inverted.
func (q query) place(pid, id int64, target string, a args) {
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

func (q query) move(pid int64, t storage.Row, op string, a args) storage.Row {
	id := a.TaskID
	from, to := t.Str("status"), a.Status
	owner := t.Str("assignee")
	secret := t.Str("claimHash")
	claimed := t["claimedAt"]
	note := a.Note
	if note == "" {
		note = op
	}
	switch op {
	case "claim_task", "claim_next_task":
		validation.Require(from == "TODO", 422, "transition")
		to = "IN_PROGRESS"
	case "block_task":
		to = "BLOCKED"
	case "complete_task":
		to = "DONE"
	case "report_implementation":
		validation.Require(from == "IN_PROGRESS", 422, "transition")
		to = from
	case "reset_task_claim":
		validation.Require(from == "BLOCKED" || from == "IN_PROGRESS", 422, "transition")
		note = validation.Text(a.Note, 4000)
		to = "TODO"
	case "update_task_status":
		validation.Require(to == "TODO" || to == "IN_PROGRESS", 422, "workflow")
	}
	result := storage.Row{"id": id, "taskId": id, "status": to, "version": t.Num("version") + 1}
	if from == to && op == "move_task" {
		q.place(pid, id, to, a)
		q.Run("UPDATE task SET version=version+1,updated_at=? WHERE id=?", storage.Now(), id)
		return result
	}
	validation.Require(from == "TODO" && to == "IN_PROGRESS" ||
		from == "IN_PROGRESS" && (to == "BLOCKED" || to == "TODO" || to == "DONE" || op == "report_implementation") ||
		from == "BLOCKED" && (to == "TODO" || to == "IN_PROGRESS") ||
		from == "DONE" && to == "IN_PROGRESS", 422, "transition")
	if (from == "IN_PROGRESS" || from == "BLOCKED") && op != "reset_task_claim" {
		validation.Require(secret != "" && secret == hash(a.ClaimToken), 403, "claim")
	}
	if to == "IN_PROGRESS" || to == "DONE" {
		validation.Require(q.Number("SELECT COUNT(*) FROM task_dependency d JOIN task p ON p.id=d.depends_on_task_id WHERE d.task_id=? AND p.status!='DONE'", id) == 0, 422, "dependency")
	}
	if from == "DONE" {
		validation.Require(q.Number("SELECT count(*) FROM task_dependency d JOIN task t ON t.id=d.task_id WHERE d.depends_on_task_id=? AND t.status<>'TODO'", id) == 0, 422, "dependency")
	}
	if to == "IN_PROGRESS" && (from == "TODO" || from == "DONE") {
		// An implicit claim must not silently take a task assigned to someone else.
		if a.Assignee == nil && (owner == "" || owner == a.defaultAssignee) {
			a.Assignee = &a.defaultAssignee
		}
		owner = validation.Text(ptr(a.Assignee), 60)
		token := rand.Text()
		secret = hash(token)
		result["claimToken"] = token
		claimed = storage.Now()
	}
	if to == "TODO" || to == "DONE" {
		secret = ""
		claimed = nil
		if to == "TODO" {
			owner = t.Str("plannedOwner")
			if owner == "" && a.defaultAssignee != "" {
				owner = a.defaultAssignee
				q.Run("UPDATE task SET planned_owner=? WHERE id=?", owner, id)
			}
		}
	}
	var block any
	if from == "BLOCKED" {
		q.Run("UPDATE task_block_event SET cleared_at=? WHERE id=?", storage.Now(), t["currentBlockEventId"])
	}
	if to == "BLOCKED" {
		validation.Require(strings.TrimSpace(a.Detail) != "", 422, "reason")
		if a.ReasonType == "" {
			a.ReasonType = "OTHER"
		}
		if a.ReasonType == "DEPENDENCY" {
			validation.Require(len(a.BlockingTaskIDs) > 0, 422, "dependency")
		}
		block = q.Run("INSERT INTO task_block_event(task_id,reason_type,detail,blocked_by,blocked_at) VALUES(?,?,?,?,?)", id, a.ReasonType, a.Detail, owner, storage.Now())
		q.Run("UPDATE task_block_event SET review_date=? WHERE id=?", validation.Date(a.ReviewDate), block)
		for _, other := range a.BlockingTaskIDs {
			validation.Require(other != id && q.Number("SELECT count(*) FROM task WHERE id=? AND project_id=? AND cancelled=0", other, pid) == 1, 422, "dependency")
			q.Run("INSERT INTO task_block_dependency(block_event_id,blocking_task_id) VALUES(?,?)", block, other)
		}
		note = a.Detail
	}
	if to == "DONE" || op == "report_implementation" {
		validation.Require(strings.TrimSpace(a.Summary) != "" && len(a.VerificationResults) > 0, 422, "evidence")
		stage := "completion"
		if op == "report_implementation" {
			stage = "implementation"
		}
		eid := q.Run("INSERT INTO task_completion_evidence(task_id,summary,changed_files,commit_ref,completed_by,completed_at,stage) VALUES(?,?,?,?,?,?,?)", id, a.Summary, a.ChangedFiles, a.CommitRef, owner, storage.Now(), stage)
		for _, v := range a.VerificationResults {
			validation.Require(strings.TrimSpace(v.Name) != "" && (v.Result == "PASSED" || v.Result == "FAILED" && stage == "implementation" || v.Result == "NOT_RUN" && strings.TrimSpace(v.Detail) != ""), 422, "evidence")
			q.Run("INSERT INTO task_completion_verification(evidence_id,name,result,detail) VALUES(?,?,?,?)", eid, v.Name, v.Result, v.Detail)
		}
		note = a.Summary
	}
	if from != to {
		q.place(pid, id, to, a)
	}
	q.Run("UPDATE task SET status=?,assignee=?,claim_hash=?,claimed_at=?,current_block_event_id=?,updated_at=?,version=version+1 WHERE id=?", to, owner, secret, claimed, block, storage.Now(), id)
	if to == "DONE" || from == "DONE" {
		if to == "DONE" {
			q.clearPlan(id)
			q.stopAlerts(id, 0)
		}
		q.syncDue(id, to == "DONE", a.RestoreRules)
	}
	q.audit(id, from, to, note)
	return result
}
