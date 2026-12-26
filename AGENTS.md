# QuestCounter operations

This repository contains the application source. Use the running instance's API to manage projects, claims, evidence and knowledge entries. Keep real databases, tokens, logs, exports and backups outside the repository. Use synthetic records and a separate data directory for development and tests.

## Server selection and read operations

- Check `TRACKER_URL` before connecting to an existing server. Keep only one reminder scheduler active. Use `./board start` only when a local instance is needed and none is running. The default address is `127.0.0.1:18728`. The data directory's `port` file or an environment override can select a different port.
- Run `./board status` and `./board overview` to check health, project goals, latest published progress, completed tasks and blockers. Set `TRACKER_LANG` to `en`, `zh-CN` or `zh-TW` for the CLI overview.
- Names and descriptions can change in the browser. Get current IDs with `./board get /api/projects`. Confirm similar project names using the context. Read `/api/projects/<id>/board`, `/dependencies`, `/knowledge` and `/reminders` under that project's API path.
- Use `/api/projects/<id>/tasks/<taskId>` for the current version, dependencies, blockers, evidence and history. Append `/history` for the log alone. Use `/api/projects/<id>/knowledge/<knowledgeId>` for a single entry or `/api/projects/<id>/knowledge?status=DRAFT` for drafts.
- List write operations with `./board tools` and inspect arguments with `./board tools <name>`. Run `./board call <name> '<JSON>'` or pass multiline JSON on stdin. The CLI retains claim credentials. Never print or forward them.

## Daily plans and task follow-ups

- Search across projects with `/api/search?q=...` and read `agenda` and `followups` from `/api/snapshot`. Verify IDs and read the full task before editing.
- Use `quick_add` for an individual task with an optional plan date and inbox reminder. Use a stable request ID for retries. Keep the plan date separate from the hard deadline.
- Use `plan_task`, `save_check_item` and `delete_check_item` with the current task version. Planning and checklist progress leave the claim, prerequisites and completion criteria in place.
- Use `save_followup` to record the contact, subject, local time and time zone. Pass the existing rule ID to reschedule. Confirm the response before calling `resolve_followup`. These reminders only go to the board inbox.

## Calendar, grouped changes and drafts

- Use `/api/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD&timezone=UTC` for up to 42 days. The end is exclusive. Choose the user's IANA time zone for reminder dates.
- Read the current project board and task versions before `batch_tasks`. Limit the selection to affected tasks. Pass only intended changes. Verify dates and reminders afterward. Use `save_view` or `delete_view` for project-specific filter presets.
- Respect unsent editor drafts. A synced draft does not authorize publishing a decision, sending a notification or changing the underlying task. Files uploaded through the editor are included in SQLite backups. Keep real attachments, private board data and backup paths outside Git.

## Research records and reviews

- Read a project's `/timeline`, `/experiments` and `/resources` under `/api/projects/<id>`. Use an explicit IANA time zone for dates in `/timeline`, `/api/project-health` and `/api/weekly`. URL-encode query values.
- Record the hypothesis and setup with `save_experiment`. Before appending observations, fetch the experiment, retain the existing fields and supply the latest version. Use a separate record for a new run. Keep the measured results distinct from the interpretation.
- Save references with `save_resource`. Avoid credentials in URLs. Directory references are copyable text. Verify the project, reference ID and current version before changes.
- For weekly reports, read the source groups and verify the linked tasks and experiments. Treat the generated text as a draft. Save edits with `save_weekly` using the report's end day and version. Keep the scope consistent. Publishing a project decision or progress entry is a separate action.

## Milestones, claims and evidence

- Use `create_project` to record the deliverable, acceptance criteria and references. Check for existing tasks before creating any. Label milestones M1, M2 and so on. Record owner, deadline, acceptance criteria and decisions needed. Mark unknown details as TBD and leave unknown date fields blank.
- Read `defaultAssignee` from `/api/snapshot` when available. Use it as the owner for new milestones and progress entries unless someone else is specified. Omit `assignee` in a new task to inherit the server default. An explicit empty string leaves the new task unassigned. Assignment does not grant a claim.
- Use `create_tasks` for a dependency graph. Within a batch, `dependsOnIndexes` starts at 1. Use `dependsOnTaskIds` for existing prerequisites. Before calling `claim_next_task`, check category, completed prerequisites and `sortOrder`. Display order is independent of claim order. Automatic claims skip other planned owners. Check the task version and confirm the handoff before using `handoff_task`. Use `claim_task` for a specific card.
- For in-progress or blocked tasks with `sharedDetails: true`, another client can use `update_task_details` with the latest `expectedVersion` to edit the description or due date. Preserve the original claim. Status changes, evidence and completion still require the claiming client or a confirmed handoff.
- Before an experiment, record the question, hypothesis, controls, metrics and decision criteria. Append the date, results, artifacts, implications and next steps afterward. Use `report_implementation` for intermediate evidence. Use `complete_task` with verification results and links when acceptance criteria are met. Record the effect on the hypothesis separately. Use `block_task` to document the blocker, who or what is needed and how work can resume.
- Read the latest version before writing. Supply `expectedVersion` or `version` as required. Read back the result. After a timeout, disconnect or conflict, inspect current state before retrying to avoid duplicates and lost edits. Only use `reset_task_claim` after confirming a handoff or lost credential and checking the task. Include a reason.

## Project progress and decisions

- Use `submit_knowledge_draft` with kind `CONVENTION` and an explicit `progressDate` in YYYY-MM-DD format. A conventional title is `Project progress · YYYY-MM-DD`. Preserve the established language of existing projects. The overview also recognizes both Chinese title formats from the [language packs](web/src/locales). Include the stage, status, hard deadline, milestone, evidence, pending decisions, next action, owner, dependencies and next review date.
- Use `DECISION` for an important decision. Record the date, choice, rationale, evidence links and source task. Reflect changed goals in the latest progress entry. Keep pending decisions as drafts. Publish verified entries with `review_knowledge`, the returned `knowledgeId`, `expectedRevision` and status `ACTIVE`.
- For weekly reviews, prioritize hard deadlines and deliveries blocking others. List new evidence, next week's priorities, outstanding dependencies and follow-up dates. Use the board for completion counts and source evidence for research conclusions.
