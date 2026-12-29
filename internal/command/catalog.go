// Package command defines the shared CLI and HTTP command contract.
package command

import "maps"

// ProjectIcons lists the icon identifiers accepted by project writes.
const ProjectIcons = "database dna clapperboard blocks audio-lines gamepad-2 shield-check code-xml brain-circuit bot cpu network flask-conical chart-column file-text book-open graduation-cap pen-tool palette rocket globe folder briefcase star"

const appearanceFields = ", icon? (" + ProjectIcons + "), color? (#RRGGBB). Empty string restores automatic matching. Omitted fields keep their current settings."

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
	"create_project":         "name, description?" + appearanceFields,
	"update_project":         "projectId, version, name, description" + appearanceFields,
	"create_tasks":           "projectId, tasks: [{title, description?, category?, due?, assignee?, dependsOnIndexes?: [1-based], dependsOnTaskIds?: [id]}]",
	"quick_add":              "projectId, title, planDate?, planEnd? (inclusive), due?, firstAt? (local YYYY-MM-DDTHH:mm with timezone), requestId?",
	"save_followup":          "taskId, expectedVersion, person, title, firstAt (local YYYY-MM-DDTHH:mm), timezone, ruleId? to replace",
	"resolve_followup":       "taskId, expectedVersion, ruleId",
	"move_plans":             "plans: [{taskId, expectedVersion, planDate (YYYY-MM-DD)}], 1–200 distinct active tasks across projects, preserving plan durations in one transaction",
	"plan_task":              "taskId, expectedVersion, planDate (YYYY-MM-DD or empty to unschedule), planEnd? (inclusive, empty for one day, omit to keep duration), pinned?, beforeId? or afterId?",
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

// Tools returns an independent copy of the CLI command catalog.
func Tools() map[string]string { return maps.Clone(operations) }

// Lookup returns an empty string for an unknown command.
func Lookup(name string) string { return operations[name] }
