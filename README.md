<img src="docs/questcounter.png" width="54" height="54" alt="" />

# QuestCounter

[![Checks](https://github.com/Question406/questcounter/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Question406/questcounter/actions/workflows/checks.yml)
[![Latest release](https://img.shields.io/github/v/release/Question406/questcounter)](https://github.com/Question406/questcounter/releases/latest)
[![Go version](https://img.shields.io/github/go-mod/go-version/Question406/questcounter)](go.mod)
[![Go coverage baseline](https://img.shields.io/badge/Go_coverage_baseline-63.63%25-blue)](VALIDATION.md#internal-package-coverage)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[CLI and operations](docs/operations.md) · [Docker and Homebrew](docs/distribution.md) · [Contributing](CONTRIBUTING.md) · [Security reports](SECURITY.md)

QuestCounter is a personal project board for developers and AI agents. Plan milestones in a browser, let an agent claim tasks with completed prerequisites, and review the evidence for each delivery. The browser and CLI read and write the same records.

One Go process serves the React interface, JSON API and server-sent events (SSE). It also schedules reminders while the browser is closed. SQLite stores projects, tasks, dependencies, progress notes, verification evidence, reminder rules and deliveries.

[Agent workflow](AGENTS.md) · [Language packs](docs/localization.md) · [Tests and measurements](VALIDATION.md) · [Third-party notices](NOTICE.md)

![English task board with prerequisites, owners, due dates and a blocked task](docs/questboard.png)

## Starting a local board

The [latest public release](https://github.com/Question406/questcounter/releases/latest) and the main branch may have different features. The new CLI commands, packaging and monitoring options documented here require a build containing those changes.

If a server already hosts your projects, [connect to it](#remote-access) and keep a single scheduler running. For a new local board, [download](https://github.com/Question406/questcounter/releases/latest) or [build](#building-for-macos-and-linux) the executable for your platform. In a macOS or Linux terminal, run the following commands from its directory.

```sh
chmod +x ./board
./board start
./board status
./board overview
```

Open the [project overview](http://127.0.0.1:18728/). The first launch creates an empty database. Use `./board stop` to stop the local process associated with the selected data directory. Run `./board serve` or `./board` for foreground operation. Both support SIGTERM and Ctrl+C.

For an always-on deployment, supervise the foreground process with systemd or launchd. Set the account, absolute executable path, persistent storage path and restart policy explicitly.

## Language and appearance

Use the globe in the top bar to select English, Simplified Chinese or Traditional Chinese. The sun selects light mode and the moon selects dark mode. Both controls are also available on the sign-in screen. The first visit uses your browser languages and system appearance. Explicit choices persist in the current browser and are shared across tabs of the same origin. Changing language leaves project content, user notes and due dates intact.

The CLI uses `TRACKER_LANG` for the overview. Set it to `en`, `zh-CN` or `zh-TW`. Otherwise the CLI checks `LC_ALL`, `LC_MESSAGES` and `LANG` in order, with English as the fallback. API keys, operation names and JSON status values stay the same in all languages.

```sh
TRACKER_LANG=en ./board overview
TRACKER_LANG=zh-CN ./board overview
```

[Dark theme preview](docs/questboard-dark.png) · [Editing translations and testing locale changes](docs/localization.md)

## Daily planning and follow-ups

Open **Today** in the sidebar and choose unfinished tasks across projects. Pin a task, drag it into place, or focus its title and press Alt+↑ or Alt+↓ to reorder it within a group. The arrow on a row moves it to the following day. The plan date is independent of the deadline, board position and claim order. Use the date controls to plan ahead and share a link such as `/?view=today&day=2027-01-08`.

![Today with a pinned task, checklist progress and a second project](docs/today.png)

In [task details](docs/task-personal.png), add checklist items and check them off as you go. The card and daily list show the completed count. Checking the final item leaves the task open for verification.

Use **Request follow-up** to record a contact, the feedback you need and when to check back. **Waiting for feedback** lists open requests across projects. The reminder goes to your own inbox. The contact receives no message and the assignee stays the same. Edit the follow-up to reschedule it or select **Reply received** to close it. Completing or cancelling the task closes its alerts.

## Carrying unfinished plans forward

The first time this browser shows unfinished plans on a new local day, the banner counts yesterday's and older tasks separately. A multi-day task remains current through its final day. Dismiss the banner to keep all dates, or reopen it from **Today** or **Calendar**.

- **Move all to today** moves every unfinished past plan to today. **Choose tasks** moves only the checked plans.
- **Reschedule** suggests dates for the remainder of the week based on daily task counts, deadlines and open dependencies. It previews linked work that would need to move, including dates beyond Sunday. Edit the dates before applying. Unscheduled prerequisites leave dependent work pending.
- The `move_plans` command accepts up to 200 distinct entries in `plans`, each with `taskId`, `expectedVersion` and `planDate`. One transaction preserves plan durations, due dates, reminders and claims. A stale selection rejects the entire batch. One browser undo reverses the batch.

## Calendar and project filters

**Calendar** opens on the week. Switch to a single day, a month or a project timeline. Use the date heading to jump, select multiple projects to filter, or use **+** to create a task. Drag an unscheduled task to a date, drag the right edge to extend the plan, or select a card to edit the dates. Moving a plan preserves its length, deadlines and reminders. Drag it back to **Unscheduled** to clear both dates. On a phone, select a date and open the unscheduled drawer to plan a task. Project colors and icons follow the project editor. The optional `planEnd` on `quick_add` and `plan_task` is inclusive. Omit it to preserve duration when moving, or pass an empty string for a single day. Clear `planDate` to remove a plan. Calendar queries return each intersecting range once with the original bounds and the first visible day. Task dates stay on the assigned day. Reminder times follow the browser's time zone. The calendar includes recorded deliveries and expands upcoming occurrences from the scheduler's cursor.

On a project board, open **Filter**, choose a sort order and select [Save as view](docs/saved-views.png). Views keep the search text, description search, status, category, owner and sorting for that project. Select a saved name to apply it. The pencil saves the current settings under an existing name. Choose **Manual order** to rearrange cards within a column.

## Batch editing and undo

Choose **Select tasks**, then select individual open cards or all visible open cards. [Edit selected tasks](docs/batch.png) can change plan dates, deadlines and categories, and add, replace or remove pending one-time inbox reminders. Clear an enabled date to remove it. Bulk reminder replacement leaves recurring rules, follow-ups, external channels and deadline rules intact. Changing a deadline separately updates its linked rules. Categories require cards in **To do**. The entire batch of up to 200 tasks must pass the version and claim checks.

Press **⌘Z** or **Ctrl+Z** outside a text field to reverse a recent edit, or use **Undo** in the sidebar or command menu. The browser tab keeps up to 30 tickets. The server keeps the latest 100 reversible actions for up to an hour or until restart. The server checks every affected row before applying a reversal. Undoing a new task cancels it, preserving history. Claims, status transitions, evidence, publication, channel changes and external delivery are outside the undo history. A non-reversible change clears the tab's shortcuts.

## Synced drafts, Markdown and files

Edits in project, task, quick add, note, reminder, experiment, resource and weekly report editors sync to this single-user board after a short pause. Wait for **Draft synced** before closing. Open the same editor on another device and choose **Resume draft**. If both copies change, choose which one to keep. Review drafts based on an older record before submitting. The trash button removes the synced draft from the board. Everyone with board access can read synced drafts.

Use the editor toolbar to [preview Markdown](docs/markdown.png), insert fenced code or write math with `$…$` and `$$…$$`. Paste a screenshot, drop a file or use the paperclip. The board supports inline PNG, JPEG, GIF and WebP images. Other files are downloads. Remote images remain unrequested. The server stores each upload immediately, even if the editor is later closed. Each file can be up to 10 MiB, with 512 MiB total per board. SQLite backups include the files. Exported Markdown keeps board-relative file links.

## Desktop notifications and installation

Open **Inbox** to install QuestCounter as a standalone app or opt in to desktop notifications on this device. Use HTTPS or a loopback address. The browser must support notifications and service workers. The first snapshot does not replay the backlog. Keep the tab or installed window open to receive new alerts, including while it runs in the background. Server reminders continue when all windows close. Offline navigation offers a reconnect page without caching private board content.

## Command menu and quick add

Press **⌘K** on macOS or **Ctrl+K** on other systems, or select **Search**. The [command menu](docs/command-menu.png) finds projects, tasks, checklist text, notes, reminders and history. Try a task number such as `#12`. Use the arrow keys and Enter to open a result, switch views, create a project or schedule a reminder. Escape dismisses the menu.

Select **Quick add** or turn a search phrase into a task. For example, type `Review the samples tomorrow at 3 pm #Field study`. The browser recognizes common English and Chinese date and time phrases locally. Use `#Project name` or `[Project name]` to select a project explicitly. Review the editable title, project, plan date and optional inbox time before saving.

![Quick add with a parsed task title, project, plan date and inbox time](docs/quick-add.png)

A date alone plans the task. A time adds a one-time inbox reminder in the browser's time zone. Quick add defaults to the day on screen when planning ahead. Saving creates the task and its reminder in one transaction. The server's default assignee applies.

## Project timeline, experiments and resources

Open **Timeline** in a project to browse [task transitions, evidence, published decisions, progress and experiment records](docs/timeline.png) by date. Filter by event type or search the list. Select a row to open its source. A task name starting with a milestone label such as `M1` identifies a milestone. Publication dates are available for new decisions. Older decisions use their creation dates. Progress and experiment records use their explicit calendar dates.

In **Experiments**, start with a name, date and hypothesis. Link an optional source task. Expand the setup section for the configuration, baseline, metrics and success criteria. Add observed results, a conclusion, the next step, GPU model and count, total GPU hours and a W&B run link when ready. Editing a plan preserves earlier versions. **Use as template** starts a new run with the setup and clears prior outcomes, hours and tracking URL. Archive and restore runs from the row menu.

![A recorded experiment with baseline, metrics, observations and a linked task in dark mode](docs/experiments.png)

[Resources](docs/resources.png) keeps GitHub, Overleaf, Google Drive, paper and other web links together with copyable server paths. Paste an address to infer the type or select it yourself. Pin frequent references. Paths remain plain text. Web links open in a separate browser tab. The server stores the references without fetching the targets. Avoid pasting private access tokens. Use **⌘K** or **Ctrl+K** to search experiment text and resource names. On narrow screens, **Project views** opens the full list of tabs.

## Project health and weekly reports

Open [Project health](docs/health.png) to filter active projects and expand a signal to see its tasks and follow-ups. A project can have more than one signal.

| Signal | Condition |
| --- | --- |
| Inactive | At least 14 calendar days since creation or the last task start, completion, evidence, published update, decision or experiment result. |
| Follow-up overdue | An open feedback request has reached its scheduled time. |
| Deadline | An incomplete task is overdue or due today through the following six days. |
| No next step | No actionable task, upcoming review or follow-up, or recorded next step in the latest update or experiment. |

Open **Weekly report** for a draft covering today and the previous six calendar days in the browser's time zone. Choose all active projects or a single project. Completed work, observations and decisions link to their sources. Blockers and pending replies reflect the current board. The next steps section includes upcoming plans, deadlines, reviews and explicitly recorded next actions. An experiment conclusion comes from the saved observation.

![A generated weekly report filtered to a single project](docs/weekly-report.png)

Choose **Edit draft** to revise the text. Save a draft by end date and project selection, compare it with the latest records, or open older drafts. The menu offers Markdown copying and download. Generating the preview is read-only. Saving a draft leaves published progress unchanged. Reports stay on the board until you share them yourself.

## Project and task workflow

- **Project overview.** Select a status count or use **Deadlines and follow-ups** to find overdue tasks, the next seven calendar days, review dates, work blocking other tasks, or tasks without deadlines. Open an item to see its task or note. Each row shows a project's goal, latest published progress and completion counts. Record the deliverable, acceptance criteria and key links in the description. Use tasks such as M1 and M2 for milestones, with an owner, category, due date and prerequisites.
- **Board.** Search by title or task number. Turn on **Include descriptions** in Filters to search task descriptions. The board shows hidden counts and offers a direct link after creation. Filter by status, category or assignee. Use Display to set the column width, card density and visible fields. Select a card for prerequisites, dependents, history and verification results. Copy a link such as `/?project=1&task=2`. The `taskId` alias also works. Closing the detail panel preserves filters and scroll position.
- **Ordering.** Drag a card or focus it and press Space to pick it up. Use the arrow keys to move it, Space to drop it or Escape to cancel. Empty columns accept drops. Ordering uses `position` and the IDs of visible neighbors. Hidden tasks keep their relative order. Without an anchor, a card goes to the end. Automated claims use `sortOrder`, then ID, among eligible tasks in the requested category. They skip tasks assigned to someone else. Use **Move to front of claim queue** in the task panel to change priority. The "Next to claim" label respects the planned assignee and unfinished prerequisites.
- **Progress and decisions.** Save a draft from a template and publish it after review. Set a progress date independently of the title. For CLI entries, send `kind: "CONVENTION"` and `progressDate` as YYYY-MM-DD. The overview picks the latest published progress date, then the largest entry ID. Drafts support editing and discarding. When you publish a correction, the original remains available in history. An unchanged template cannot be published.
- **Concurrent edits.** Both clients use `POST /api/call/<operation>`. Moves validate the task version and `boardVersion` in a single transaction. Conflicts return HTTP 409. Zustand rolls back optimistic updates. SSE notifications, reconnection and returning to a tab refresh the snapshot. Merge independent field changes and review conflicting values before saving. Unsaved forms ask before discarding edits. The browser retries a lost creation response with the same request ID. API callers can set a distinct `requestId` per intended creation of a project, task batch, entry or rule and reuse that ID only for identical retries.

| State | Available actions |
| --- | --- |
| `TODO` | Edit details and prerequisites. Cancel or restore a task after detaching downstream dependencies. Claim with an assignee once all prerequisites are done. |
| `IN_PROGRESS` | The claiming client can edit the description and deadline, report intermediate evidence, record a blocker, return to the backlog or complete with verification results. A personal board can also allow detail edits from another client. |
| `BLOCKED` | Edit details, resume or return to the backlog. The block history remains available. |
| `DONE` | Claim again after resolving any dependent tasks that have already left the backlog. |

Use **Edit project → Archive project** to preserve a project in read-only form. Archiving pauses its rules and cancels pending deliveries. Open it from All projects to restore it. Resume each reminder explicitly.

Set `TRACKER_DEFAULT_ASSIGNEE` on a personal server to prefill new tasks and progress templates for every client. For example, with the default `Alex`, omitting `assignee` in a `create_tasks` item assigns it to Alex. Provide another name to override it or use `"assignee": ""` to leave the task open. Assignment alone keeps the task in the backlog. An explicit claim is still required to start work.

When no name is supplied, `claim_next_task` uses the server default and skips other planned assignees. `claim_task` can use the default on an unassigned task or one already assigned to that person. Returning work to the backlog restores the planned assignee, falling back to the server default when the plan is empty. Changing the default leaves existing records and active claims intact.

### Editing a claimed task from another device

On a private board used by one person, set `TRACKER_SHARED_DETAILS_OWNER=Alex` on the server and restart it. Clients that can access this board may edit the description and due date of in-progress and blocked tasks assigned to Alex. Every edit checks the current task version. Linked reminders follow deadline changes. The original claim remains valid for status changes, progress reports and completion.

The setting is off by default and independent of `TRACKER_DEFAULT_ASSIGNEE`. The name selects tasks by their current assignee. It does not identify who is using the device. Leave this setting unset on a shared server. When enabled, a client without the claim can edit only these two fields of a matching blocked task, and the holder retains the full blocked-task editor.

The task panel checks whether this browser holds the claim. Use **Transfer claim here** after confirming the handoff with the previous owner. A reason and the current task version are required. The old credential becomes invalid and the task keeps its status, evidence and history.

When a claim succeeds, the CLI stores its credential under `TRACKER_DATA/claims`, scoped to the service URL. The browser stores claims per origin. The database stores a digest. If you lose access to the client that claimed a task, check its current status and owner first. Use `./board call reset_task_claim '{"taskId":1,"note":"Handed over to a new client"}'` to return it to the backlog before claiming it again.

### Task and date selection

Select a task property to edit it. **Assignee** accepts a new name or a recent assignee. Open **Prerequisites** to search by name or task ID, narrow the list by status and select multiple tasks. On the board, open **Filter → Status** to see counts for each state. The category and assignee filters work independently. In **Display**, adjust the column width and choose which card details to show.

[Task editor](docs/task-editor.png) · [Prerequisite search](docs/prerequisites.png) · [Board filter](docs/board-filter.png)

Open a date row to select a day, use a shortcut or type `YYYY-MM-DD` and press Enter. In the calendar, the arrow keys move by day or week. Page Up and Page Down change the month. Hold Shift to change the year. Enter selects the highlighted day. Escape dismisses the current picker and returns focus to the row. On small screens, the calendar and clock open in their own dialogs.

## CLI examples

Run `board help` to list commands, `board version` to inspect the local build and `board doctor` to check the connected server. Use `board openapi` to write the [API reference](docs/operations.md#api-reference) to standard output. The [shell completion guide](docs/operations.md#cli-commands-and-completion) covers Bash, Zsh and Fish.

Run `./board tools` to list operations or `./board tools <name>` to inspect parameters. These examples assume an empty database. For an existing project, read its actual IDs, versions and revisions first. Omit the JSON argument to read it from stdin.

```sh
./board call create_project '{"name":"Benchmark","description":"Reproduce the baseline and publish the evaluation report"}'
./board call create_tasks '{"projectId":1,"tasks":[{"title":"Check the baseline","category":"TEST"},{"title":"M1 · Evaluation report","category":"DOC","dependsOnIndexes":[1]}]}'
./board get /api/projects/1/board
./board get /api/projects/1/dependencies
./board call claim_next_task '{"projectName":"Benchmark","category":"TEST","assignee":"Codex"}'
./board call report_implementation '{"taskId":1,"summary":"Smoke test passed","verificationResults":[{"name":"smoke","result":"PASSED"}]}'
./board get /api/projects/1/tasks/1
./board call complete_task '{"taskId":1,"expectedVersion":3,"summary":"Baseline reproduced","verificationResults":[{"name":"Full suite","result":"PASSED"}],"commitRef":"https://example.org/run/1"}'
./board call submit_knowledge_draft '{"projectId":1,"kind":"CONVENTION","title":"Baseline review","progressDate":"2027-01-03","reviewDate":"2027-01-06","content":"Stage · Writing\nMilestone · M1\nEvidence · Task #1 accepted\nNext step · Review failed samples\nNext review · 2027-01-06","sourceTaskId":1}'
./board call review_knowledge '{"projectId":1,"knowledgeId":1,"expectedRevision":1,"status":"ACTIVE"}'
./board overview
```

Each project can match its icon and color to its name using local English and Chinese keyword rules. Unmatched names use a folder and a stable color. In the project editor, select an icon or color to keep it through renames. Restore automatic matching separately for each setting. The optional `icon` and `color` fields on `create_project` and `update_project` take an icon ID (see `./board tools update_project`) and a hex color such as `#6486d6`. Send an empty string to restore automatic matching. Omit a field on update to preserve it.

Use `update_project`, `update_task_details` and `set_task_dependencies` to edit by ID. A `block_task` request includes `taskId`, `reasonType`, `detail` and optional `blockingTaskIds`. Use the dedicated operations for blocking and completion. Completion requires at least one verification entry. A `FAILED` result prevents completion, and `NOT_RUN` requires an explanation. QuestCounter records the results you supply. Run external experiments and tests separately.

### Planning commands

Read `/api/snapshot` for the cross-project agenda and outstanding follow-ups. Search with `/api/search?q=...` using a URL-encoded query. The CLI takes structured fields for quick entry. For example, the following command plans a task with a one-time inbox reminder.

```sh
./board call quick_add '{"projectId":1,"title":"Compare samples","planDate":"2099-04-06","firstAt":"2099-04-06T15:00","timezone":"America/Los_Angeles","requestId":"samples-1"}'
```

Use `plan_task` to change or clear a day, `save_check_item` and `delete_check_item` to edit the checklist, and `save_followup` and `resolve_followup` to manage feedback. Read the current task version before each edit. See `./board tools <name>` for the individual fields.

### Calendar, batch and view commands

```sh
./board get '/api/calendar?start=2031-01-01&end=2031-02-01&timezone=UTC'
./board call save_view '{"projectId":1,"name":"Open by deadline","view":{"status":"TODO","sort":"due"}}'
./board call batch_tasks '{"projectId":1,"selection":[{"id":1,"version":1},{"id":2,"version":1}],"plan":"2031-01-08"}'
```

Calendar ranges include the start and exclude the end, with a 42-day maximum. Read the current versions from the board first. Omitting a batch field keeps its value, while an empty date clears it. For reminder replacement, pass `replaceAlerts: true` and each selected task's current `alerts` array in ascending rule ID order. Each entry needs `id` and `version`. An omitted `firstAt` clears those alerts.

### Research commands

Use `./board tools <operation>` for the full field list. Read the latest version before editing. The following commands use a sample project ID and UTC. Adjust both for your board.

```sh
./board get '/api/projects/1/timeline?timezone=UTC'
./board get /api/projects/1/experiments
./board get /api/projects/1/resources
./board get '/api/project-health?timezone=UTC'
./board get '/api/weekly?timezone=UTC&project=1'
./board call save_resource '{"projectId":1,"name":"Reference set","kind":"directory","url":"lab:~/runs/control","pinned":true}'
./board call save_experiment '{"projectId":1,"title":"Throughput","experiment":{"day":"2027-01-08","hypothesis":"Batching improves throughput","baseline":"Single sample","metrics":"Samples per second","criteria":"p95 below 50 ms"}}'
```

Read `/api/projects/1/experiments/<id>` for the current experiment and earlier versions. Edits to experiments and resources replace the editable fields and require `expectedVersion`. Use `archive_experiment` to archive or restore a run and `delete_resource` to remove a reference. The weekly endpoint returns grouped sources and saved draft metadata. Omit `project` for a combined report. Add `draft=<id>` to read a saved draft with the same scope. Use `save_weekly` with the report's end date in `progressDate`, the edited `content` and `expectedVersion` (zero for the first save).

## Configuration and storage

Pass `--config <file>` before the subcommand. Pass command flags after the subcommand and before file arguments. See the [configuration reference](docs/operations.md#configuration-precedence) for JSON keys, environment settings and flags. Scheduled backups and the loopback diagnostics listener are opt-in.

| Setting | Behavior |
| --- | --- |
| `TRACKER_DATA` or `-data` | New installations use `~/.questcounter`. Choose a private directory on local storage with file locking, Unix sockets and SQLite WAL support. |
| `TRACKER_ADDR` or `-addr` | Default `127.0.0.1:18728`. Use an IP and port or `unix` for a private HTTP socket. A file named `port` in the data directory can override the default loopback port. |
| `TRACKER_URL` | Client-only HTTP(S) base URL. Defaults to the address derived from `TRACKER_ADDR`. The CLI accepts HTTPS or loopback HTTP. |
| `TRACKER_TOKEN` | Private access token of at least 24 characters. Required on non-loopback addresses. Supply it separately to the server and each CLI. |
| `TRACKER_DEFAULT_ASSIGNEE` | Optional server-wide display name, up to 60 characters on one line. Restart the service to apply it. Leave unset to keep new tasks unassigned by default. |
| `TRACKER_SHARED_DETAILS_OWNER` | Optional exact assignee name for [cross-device detail editing](#editing-a-claimed-task-from-another-device) on a personal board. Use one line of up to 60 characters. |
| `TRACKER_WEBHOOK_HOSTS` | Comma-separated HTTPS hosts without spaces. Explicit ports must match. External delivery is disabled by default. |
| `-paused` | Pause reminders and scheduled backups during recovery checks. Browser and CLI writes are still possible. |
| `-local-hooks` | Allow loopback HTTP receivers for tests. Restart without this flag afterward. |

The database is `tracker.sqlite`, with WAL and SHM files during operation. The directory also contains the control socket, lock, PID, logs and local claim credentials. Use `umask 077` and owner-only access. Keep live databases off multi-machine sync drives. Keep databases, exports, backups, tokens and webhook URLs out of Git. Protect backups as carefully as the live database because they contain webhook URLs.

**Upgrades.** [Back up the database](#sqlite-backup-and-recovery), stop the service, replace the executable and restart with the same data directory and address. Verify the result with `./board status` and `./board overview`.

**Alternate port.** Write a port number such as `18729` into the data directory's `port` file. Both local server and CLI then use `127.0.0.1:18729`. Explicit `-addr` and `TRACKER_ADDR` override the file. `TRACKER_URL` can still direct the CLI to another host.

## Remote access

On a shared server, `./board serve -addr unix` listens on `http.sock` in the private data directory without opening a TCP port for the board. Use `TRACKER_ADDR=unix ./board doctor` on the server. See [Unix socket access and SSH forwarding](docs/operations.md#unix-socket-access) for directory permissions and browser setup.

For TCP, run `./board serve` on the server with its default loopback address. On each client, forward a local port over SSH.

```sh
ssh -NT -o ExitOnForwardFailure=yes -L 127.0.0.1:18728:127.0.0.1:18728 your-server
```

Keep the tunnel open. Visit [the forwarded board](http://127.0.0.1:18728/) or use `TRACKER_URL=http://127.0.0.1:18728 ./board overview`. Other users on a shared host may be able to reach its loopback ports. Enable authentication there. Generate a token with `openssl rand -hex 32` and store it in a restricted environment file outside the repository. Keep the token separate from the service address.

For a private domain, use an authenticated HTTPS reverse proxy over a private network or VPN. Forward the original Host including port, Origin, Authorization and Cookie headers. Disable buffering and caching for `/api/events`. Set the read timeout above the 15-second heartbeat interval. Browser sign-in establishes an HttpOnly session that expires when the server restarts.

The service itself speaks HTTP. A private listener such as `-addr <private-IP>:18728` needs a trusted path to its HTTPS proxy. Avoid sending tokens over unencrypted networks. Clients with the service token share administrative access. Task claims have separate credentials.

```sh
export TRACKER_URL="https://tracker.example.net"
# Load TRACKER_TOKEN from protected local storage.
./board status
./board overview
```

## Reminder scheduling and delivery

Open **Reminders → New reminder**. Enter a title and review the current schedule and destinations. **Presets** offers **In 15 min**, **Tomorrow at 9**, **Mon–Fri** and **Mondays**. The two weekly presets start at 09:00 in the selected time zone.

![Reminder editor with a weekday schedule in Los Angeles and delivery to the inbox](docs/reminder-preview.png)

- **Start date** opens the calendar. Dots mark upcoming runs calculated by the server.
- **Time** opens a 24-hour clock. Select a preset, use the hour and minute columns or type `09:30` or `0930`. Confirm a custom time with the checkmark or Enter in the text field.
- **Repeat** offers **Once**, **Daily** and **Weekly**. Set an interval in days or select weekdays. Enable **Use a different first run** to set the first time separately.
- **Time zone** accepts a city, an IANA zone name or a UTC offset.
- **Notify via** shows the saved channels. Select the inbox or named destinations there.
- **Next run** expands to show up to three occurrences for recurring schedules. If the selected time zone differs from the browser time zone, the preview displays both dates and times side by side.

![Selecting a start date beside the reminder editor](docs/reminder-calendar.png)

[Weekday selection](docs/reminder-repeat.png) · [Time picker](docs/time-picker.png) · [Two time zones in dark mode](docs/reminder-dark.png)

The start date is the earliest eligible calendar day. An explicit first run overrides the recurring time for that occurrence. Recurrences skip nonexistent local times and fire once for a repeated wall-clock time. Editing a schedule or resuming a rule schedules future occurrences. A server restart still catches up the latest missed event.

For a deadline reminder, open a dated task and choose **New reminder**. Select the number of calendar days before its deadline, with zero for the due date. Moving the deadline updates the reminder. Clearing the date, cancelling or completing the task suspends it. Reopening offers a choice to restore eligible reminders.

### Notification channels

- **Inbox** works without external configuration. Open the bell to read messages, snooze one for 15 minutes, mark all read, or revisit read messages. These are in-app messages.
- **Webhooks** require an explicit server allowlist. Set `TRACKER_WEBHOOK_HOSTS=hooks.example.net` on the server and restart it. Use **Reminders → Channel settings** to name a destination, enter its HTTPS URL once, review linked rules, and optionally send a test message. Other projects can reuse the channel. The URL path and query stay on the server.
- **Project defaults** apply to new reminders. Each reminder stores its own selection of up to ten external channels and an optional inbox target. Changing defaults leaves previous recipients unchanged. Rotating or disabling a destination cancels queued attempts to the old address. An HTTP request already in progress can still finish.
- **Delivery history** supports filtering by rule and failed attempts. Pause, resume, duplicate or archive rules from the list. Retry pending failures immediately or cancel further attempts. Archiving cancels outstanding retries and keeps history.

### Scheduling with the CLI

Use `align: true` for the first occurrence matching the chosen pattern. For an independent first occurrence, omit `align` and set `futureOnly: true` to avoid a catch-up send on creation. Weekday numbers start at zero on Sunday. The preview returns Unix seconds.

```sh
./board get /api/channels
./board call preview_rule '{"rule":{"firstAt":"2027-01-04T09:30","frequency":"weekly","localTime":"09:30","weekdays":[1,4],"timezone":"Asia/Shanghai","align":true}}'
./board call save_rule '{"projectId":1,"enabled":true,"rule":{"title":"Review the evaluation","align":true,"firstAt":"2027-01-04T09:30","frequency":"weekly","localTime":"09:30","weekdays":[1,4],"timezone":"Asia/Shanghai","board":true,"channelIds":[]}}'
./board get /api/projects/1/reminders
```

The scheduler checks for due rules every second. A transaction records each unique `(event_id,target)` and the next run before delivery. On restart, only the latest missed occurrence is queued. Older, unattempted targets are marked skipped. Failed deliveries retry with exponential backoff from five seconds to one hour. Requests time out after six seconds, follow no redirects and require a 2xx response. The UI shows upcoming triggers and the latest 200 delivery records plus older outstanding attempts.

Each webhook POST sends JSON with `eventId`, `projectId`, `ruleId`, `title` and `due` in Unix seconds. The `Idempotency-Key` header carries the same event ID. Delivery is at least once. If the process stops after the receiver accepts a request but before the result is recorded, the receiver may see the same event again. Deduplicate by event ID before forwarding to Slack or a calendar.

## Go packages and source layout

[cmd/board](cmd/board/main.go) starts the CLI with the embedded website. An HTTP command enters [httpapi](internal/httpapi/handler.go), passes through [tracker.Service.Call](internal/tracker/service.go) and runs in the feature package that owns the change. Reads use [Service.Read](internal/tracker/read.go) so the project, task details and reminders in a response come from one SQLite snapshot.

| Package | Responsibility |
| --- | --- |
| [cli](internal/cli/) | Process configuration, server lifecycle, HTTP client, local claim credentials and localized summaries. |
| [httpapi](internal/httpapi/) | Access checks, request decoding, routes, attachment uploads and downloads, JSON responses and events. |
| [command](internal/command/) | Command names, CLI help and the JSON input shared by clients and the service. |
| [tracker](internal/tracker/) | Project and knowledge workflows, drafts, search, command routing, creation retries and read snapshots. |
| [tasks](internal/tasks/) | Creation, claims, dependencies, transitions, evidence, batch edits, planning and saved views. |
| [reminders](internal/reminders/) | Rules, channels, task alerts, inbox, webhook delivery and retries. |
| [schedule](internal/schedule/) | Wall-clock recurrence, deadline offsets and previews shared by reminders and the calendar. |
| [research](internal/research/) | Experiment revisions and project references. |
| [reports](internal/reports/) | Project timelines, health indicators and weekly drafts. |
| [undo](internal/undo/) | Session-scoped undo records, conflict checks and restoration. |
| [storage](internal/storage/) | SQLite connections, transactions, queries, integrity checks and backups. |
| [schema](internal/schema/) | Numbered [migrations](internal/schema/migrations/), data backfills and snapshot import. |
| [validation](internal/validation/) | Common input checks, version preconditions and error codes. |
| [testkit](internal/testkit/) | Temporary boards, synthetic records and assertions shared by integration tests. |

### Adding a board operation

1. Register the command in [catalog.go](internal/command/catalog.go). Preserve the order and JSON tags of existing [input fields](internal/command/input.go) because retries compare the serialized request to an existing receipt.
2. Route the operation in [commands.go](internal/tracker/commands.go). Pass the current transaction into the feature package so validation, writes and history commit together. Keep network calls outside that transaction.
3. Add tests beside the feature. For a schema change, append a numbered migration and cover upgrades from the preceding version in [the schema tests](internal/schema/upgrade_test.go).

### Running Go tests

Run `make test-go` from a fresh checkout without installing Node dependencies. Use `go test ./internal/tasks` to focus on a package. The CLI and progress templates read the [source catalogs](web/src/locales/catalog.go) directly. Run `make test` to build the frontend and test every Go package, including the entry point that [embeds the compiled site](web/embed.go).

## Frontend feature modules

[main.tsx](web/src/main.tsx) mounts React in Strict Mode. [App](web/src/app/App.tsx) owns sign-in, navigation and global dialogs. [useBrowser](web/src/app/useBrowser.ts) starts the event stream and browser subscriptions on mount and releases them on unmount. [Pages](web/src/app/Pages.tsx) loads personal pages or opens a [workspace](web/src/app/Workspace.tsx) when the snapshot matches the selected project.

| Directory under [web/src](web/src/) | Responsibility |
| --- | --- |
| [domain](web/src/domain/) | Project, task, board and reminder types shared by the API and UI. |
| [api](web/src/api/) | HTTP requests, typed command parameters and results, and separate agenda and project snapshots. |
| [state](web/src/state/) | Zustand selectors, navigation, snapshot refresh, mutations, claim credentials and per-tab undo tickets. |
| [ui](web/src/ui/) | Reusable controls, including dialogs and date and time pickers. |
| [shared](web/src/shared/) | Draft synchronization, conflict resolution, Markdown and page queries shared by features. |
| [lib](web/src/lib/), [locales](web/src/locales/) | Date arithmetic, formatting helpers and language catalogs. |
| [features](web/src/features/) | Pages, controls, hooks and business rules owned by a feature. |
| [app](web/src/app/) | Page composition, lazy loading and the lifetime of browser listeners. |

### Feature ownership

| Directory under [web/src/features](web/src/features/) | Responsibility |
| --- | --- |
| [projects](web/src/features/projects/) | Overview, agenda, project editing and notes. |
| [board](web/src/features/board/) | Columns, drag and drop, filters, saved views and batch actions. |
| [tasks](web/src/features/tasks/) | Creation, details, dependencies, claims, handoff, transitions and evidence. |
| [planning](web/src/features/planning/) | Daily plans, calendar, checklists and follow-ups. |
| [commands](web/src/features/commands/) | Command menu, quick add and its bilingual parser. |
| [reminders](web/src/features/reminders/) | Rules, delivery history, channels, schedule previews and time zones. |
| [inbox](web/src/features/inbox/) | Unread items, snooze, desktop alerts and app installation. |
| [research](web/src/features/research/) | Experiment setup, observations, revisions and project resources. |
| [reports](web/src/features/reports/) | Project health, timeline, weekly reports and links to source records. |

Use relative imports for siblings and `@/` for imports from the source root. The [TypeScript config](web/tsconfig.json) supplies the alias to Vite. The [import tests](web/tests/architecture/imports.unit.spec.ts) follow static imports, re-exports and lazy routes from the entry point. They check for cycles, unreachable modules and dependencies from reusable layers back into pages.

### Adding a frontend behavior

1. Put the component and its styles in the owning feature. Keep calculations independent of React when possible, as in [daily planning](web/src/features/planning/agenda.ts) and [drop placement](web/src/features/board/drop.ts). The global [layout](web/src/styles/layout.css) and [control styles](web/src/styles/controls.css) define the load order for shared rules.
2. Select only the store fields the view needs. Use [useProject](web/src/state/project.ts) for the active board and its dialogs. Keep transient input in the editor. Use [useDraft](web/src/shared/editing/useDraft.ts) for fields that should resume on another device.
3. Define write parameters and consumed response fields in the [command types](web/src/api/commands.ts). Use [call](web/src/state/mutations.ts) for actions and [useFormCommand](web/src/state/useFormCommand.ts) for forms that can create records. Creation retries must match the [server receipt rules](internal/tracker/creation.go).
4. Add focused tests under the corresponding [web test directory](web/tests/). Run `npm run typecheck` and `npm run test:unit` in `web/` after `npm ci`. Run `make browser` from the repository root to rebuild the embedded UI and CLI and exercise the full suite.

## Building for macOS and Linux

Use Go 1.26.12 or a compatible newer version, Node.js and npm. See the [tested versions](VALIDATION.md). The lockfiles are `go.mod`, `go.sum`, `web/package.json` and `web/package-lock.json`. Build the web assets before running Go commands in a fresh checkout.

```sh
make build
# Equivalent steps
(cd web && npm ci && npm run build)
CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-s -w" -o board ./cmd/board
```

The executable bundles SQLite, the web interface, translations and time zone data. Copy the binary to the target host to run it. Outbound HTTPS needs system CA certificates and DNS. Reuse the same frontend build for Mach-O on macOS and static ELF on Linux.

```sh
mkdir -p bin
for target in darwin-arm64 darwin-amd64 linux-arm64 linux-amd64
do
  GOOS="${target%-*}" GOARCH="${target#*-}" CGO_ENABLED=0 \
    go build -buildvcs=false -trimpath -ldflags="-s -w" -o "bin/board-$target" ./cmd/board
done
```

## Publishing a GitHub Release

Push a version tag on a commit that contains the [Release workflow](.github/workflows/release.yml). For example, to publish version `1.9.0` from the current commit, run the following commands.

```sh
git tag -a v1.9.0 -m "QuestCounter 1.9.0"
git push origin v1.9.0
```

Use `vMAJOR.MINOR.PATCH` for a stable release. A suffix such as `-rc.1` creates a prerelease and leaves **Latest** unchanged. The workflow sets the npm versions in its temporary checkout and passes the same version to the Go linker. It does not commit these changes. Local development builds keep their source version.

To preview a release, open [Actions → Release](https://github.com/Question406/questcounter/actions/workflows/release.yml), select **Run workflow**, choose a branch and enter a proposed tag. The preview runs the build and tests, displays the notes in the job summary and saves a `release` artifact for three days. It cannot create a tag or publish a release.

The notes list up to 20 first-parent commit titles since the most recent reachable stable release and link to the full comparison. Use descriptive English commit titles. The build embeds the same web assets in all four executables, checks the version and runs the Linux amd64 binary against an isolated database.

The preview rehearses an upgrade from the latest stable Linux executable and tests Docker volume persistence with synthetic data. On a version tag, the workflow attests the build, creates a draft and checks all eight uploads before publication. The downloads include four raw executables, an OpenAPI document, a Homebrew formula, an SPDX inventory and `SHA256SUMS`. See [container publishing and tap configuration](docs/distribution.md) for the downstream jobs. If an upload stops midway, rerun the failed job. The job resumes a matching draft, refuses to replace different assets and leaves published releases untouched.

## SQLite backup and recovery

Version 1.8.0 keeps schema 16 and opens a 1.7.0 database without migration. Version 1.7.0 upgrades SQLite from schema 14 to 16. Migration 15 adds project icons and colors. Migration 16 adds an inclusive plan end date. Existing single-day plans keep their dates. Version 1.6.0 cannot open a version 16 database. The server upgrades older schemas in a single transaction on first start. Take a consistent backup and keep the previous executable before upgrading. Rehearse on an isolated copy with the scheduler paused. Verify counts, claims, links, evidence and next runs. To roll back, stop the new service and restore the matching pre-upgrade database with its previous executable. Reconcile any writes accepted after the upgrade first.

Run `backup` on the database host. The command reads local files even when `TRACKER_URL` points elsewhere. It uses SQLite `VACUUM INTO` to include committed WAL data. Backup and restore check integrity and foreign keys and refuse to overwrite an existing destination. The target filesystem must support hard links within the same directory.

```sh
# On the original host, while the service is running
umask 077
mkdir -p "$HOME/tracker-backups"
./board backup "$HOME/tracker-backups/checkpoint.sqlite"

# On the new host, after securely copying the checkpoint to the path below
export TRACKER_DATA="$HOME/questcounter-restored"
./board restore "$HOME/tracker-backups/checkpoint.sqlite"
./board check
./board start -paused
./board status
./board overview
./board get /api/projects/1/reminders
```

### Moving QuestCounter to another server

1. Rehearse recovery with a live backup. Keep the destination scheduler paused and prevent client writes. Compare projects, tasks, evidence, rules, next runs and outstanding retries.
2. Freeze client writes. Stop the source instance and disable automatic restarts. Make a fresh final backup to capture changes since the rehearsal.
3. Stop the rehearsal and restore the final backup into another empty directory. Configure the token, webhook allowlist and HTTPS endpoint. Run `check` and verify the paused instance.
4. Confirm the scheduler on the source host has stopped. Restart the destination without `-paused`, switch clients and check deliveries. Keep one active scheduler.
5. For rollback, stop the new instance first. If it accepted writes or delivered reminders, back it up and reconcile changes before switching back.

## Components and tests

`QuestBoard` renders tasks, `QuestDetail` shows the detail panel and `QuestLog` displays history. The name refers to the quest counter in *Monster Hunter*. Select the sidebar logo to read the story. The board uses a moss-green emblem, violet corners on active tasks and a camp illustration. See [artwork and attribution](NOTICE.md).

QuestCounter is a single-user service with a CLI. Scope excludes a full MCP server, role-based permissions, repository browsing and scanning, and workflow design. A dedicated worker sends webhooks sequentially while the independent inbox scheduler continues processing.

```sh
make check vuln coverage openapi
(cd web && npm test)  # Full Playwright suite, requires Chrome
python3 scripts/restart_test.py
python3 scripts/measure.py
```

Tests use temporary data directories and loopback receivers. The Go race detector needs a native C toolchain. See [development checks](CONTRIBUTING.md#continuous-integration) for formatting, vulnerability scanning and CI artifacts. Run `./board licenses` to read the project license and third-party notices.

## License

QuestCounter is available under the [MIT License](LICENSE). Third-party components retain their [own licenses and attribution](NOTICE.md).
