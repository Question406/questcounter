<img src="docs/questcounter.png" width="54" height="54" alt="" />

# QuestCounter

QuestCounter is a personal project board for developers and AI agents. Plan milestones in a browser, let an agent claim tasks with completed prerequisites, and review the evidence for each delivery. The browser and CLI read and write the same records.

One Go process serves the React interface, JSON API and server-sent events (SSE). It also schedules reminders while the browser is closed. SQLite stores projects, tasks, dependencies, progress notes, verification evidence, reminder rules and deliveries.

[Agent workflow](AGENTS.md) · [Language packs](docs/localization.md) · [Tests and measurements](VALIDATION.md) · [Third-party notices](NOTICE.md)

![English task board with prerequisites, owners, due dates and a blocked task](docs/questboard.png)

## Starting a local board

If a server already hosts your projects, [connect to it](#remote-access) and keep a single scheduler running. For a new local board, download or [build](#building-for-macos-and-linux) the executable for your platform. In a macOS or Linux terminal, run the following commands from its directory.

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

## Project and task workflow

- **Project overview.** Each row shows a project's goal, latest published progress and completion counts. Record the deliverable, acceptance criteria and key links in the description. Use tasks such as M1 and M2 for milestones, with an owner, category, due date and prerequisites.
- **Board.** Search by title or task number. Filter by status, category or assignee. Use Display to set the column width, card density and visible fields. Select a card for prerequisites, dependents, history and verification results. Copy a link such as `/?project=1&task=2`. The `taskId` alias also works. Closing the detail panel preserves filters and scroll position.
- **Ordering.** Drag a card or focus it and press Space to pick it up. Use the arrow keys to move it, Space to drop it or Escape to cancel. Empty columns accept drops. Ordering uses `position` and the IDs of visible neighbors. Hidden tasks keep their relative order. Without an anchor, a card goes to the end. Automated claims use `sortOrder`, then ID, among eligible tasks in the requested category.
- **Progress and decisions.** Save a draft from a template and publish it after review. For progress entries, use `CONVENTION` with the title `Project progress · YYYY-MM-DD` or its localized equivalent. The overview selects the latest published entry by the date in its title, then by ID. Decisions can reference a source task.
- **Concurrent edits.** Both clients use `POST /api/call/<operation>`. Moves validate the task version and `boardVersion` in a single transaction. Conflicts return HTTP 409. Zustand rolls back optimistic updates. SSE notifications, reconnection and returning to a tab refresh the snapshot. On a conflict, review the latest values and choose whether to keep your draft. Reloading or closing a page discards unsaved form text.

| State | Available actions |
| --- | --- |
| `TODO` | Edit details and prerequisites. Claim with an assignee once all prerequisites are done. |
| `IN_PROGRESS` | Report intermediate evidence, record a blocker, return to the backlog or complete with verification results. |
| `BLOCKED` | Edit details, resume or return to the backlog. The block history remains available. |
| `DONE` | Claim again after resolving any dependent tasks that have already left the backlog. |

When a claim succeeds, the CLI stores its credential under `TRACKER_DATA/claims`, scoped to the service URL. The browser stores claims per origin. The database stores a digest. If the claiming client is unavailable after a handoff or migration, check the task first. Use `./board call reset_task_claim '{"taskId":1,"note":"Handed over to a new client"}'` to return it to the backlog before claiming it again.

## CLI examples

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
./board call submit_knowledge_draft '{"projectId":1,"kind":"CONVENTION","title":"Project progress · 2027-01-03","content":"Stage · Writing\nMilestone · M1\nEvidence · Task #1 accepted\nNext step · Review failed samples\nNext review · 2027-01-06","sourceTaskId":1}'
./board call review_knowledge '{"projectId":1,"knowledgeId":1,"expectedRevision":1,"status":"ACTIVE"}'
./board overview
```

Use `update_project`, `update_task_details` and `set_task_dependencies` to edit by ID. A `block_task` request includes `taskId`, `reasonType`, `detail` and optional `blockingTaskIds`. Use the dedicated operations for blocking and completion. Completion requires at least one verification entry. A `FAILED` result prevents completion, and `NOT_RUN` requires an explanation. QuestCounter records the results you supply. Run external experiments and tests separately.

## Configuration and storage

Pass flags after the subcommand and before file arguments. Explicit command-line flags take precedence over environment defaults.

| Setting | Behavior |
| --- | --- |
| `TRACKER_DATA` or `-data` | New installations use `~/.questcounter`. Choose a private directory on local storage with file locking, Unix sockets and SQLite WAL support. |
| `TRACKER_ADDR` or `-addr` | Default `127.0.0.1:18728`. Provide the address and port together. A file named `port` in the data directory can override the default loopback port. |
| `TRACKER_URL` | Client-only HTTP(S) base URL. Defaults to the address derived from `TRACKER_ADDR`. The CLI accepts HTTPS or loopback HTTP. |
| `TRACKER_TOKEN` | Private access token of at least 24 characters. Required on non-loopback addresses. Supply it separately to the server and each CLI. |
| `TRACKER_WEBHOOK_HOSTS` | Comma-separated HTTPS hosts without spaces. Explicit ports must match. External delivery is disabled by default. |
| `-paused` | Pause the reminder scheduler during recovery checks. Browser and CLI writes are still possible. |
| `-local-hooks` | Allow loopback HTTP receivers for tests. Restart without this flag afterward. |

The database is `tracker.sqlite`, with WAL and SHM files during operation. The directory also contains the control socket, lock, PID, logs and local claim credentials. Use `umask 077` and owner-only access. Keep live databases off multi-machine sync drives. Keep databases, exports, backups, tokens and webhook URLs out of Git. Protect backups as carefully as the live database because they contain webhook URLs.

**Upgrades.** If the new default directory lacks a database and `~/.projtracker/tracker.sqlite` exists, QuestCounter continues using the legacy directory. No renaming or reimport is needed. Make a consistent backup, stop the old process, replace the executable and restart with the same data path and address.

**Alternate port.** Write a port number such as `18729` into the data directory's `port` file. Both local server and CLI then use `127.0.0.1:18729`. Explicit `-addr` and `TRACKER_ADDR` override the file. `TRACKER_URL` can still direct the CLI to another host.

## Remote access

Run `./board serve` on the server with its default loopback address. On each client, forward a local port over SSH.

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

In Reminders, enter a title, first local run time, IANA time zone, enabled state and delivery targets. The first run is independent of the recurrence. Repeat every N calendar days at a wall-clock time or select weekdays, with Sunday numbered 0. Recurrences skip missing local times during daylight saving changes and run once for a repeated wall-clock time. Disabling a rule pauses its pending retries too.

The bell opens the inbox, where reminders can be marked as read. For webhooks, enter one URL per line, up to ten. Allow the hosts on the server, for example with `TRACKER_WEBHOOK_HOSTS=hooks.example.net`, and restart. The editor masks paths and query strings. Keep the placeholder lines to reuse configured targets.

```sh
./board call save_rule '{"projectId":1,"enabled":true,"rule":{"title":"Review the evaluation","firstAt":"2027-01-04T09:30","frequency":"weekly","localTime":"09:30","weekdays":[1,4],"timezone":"Asia/Shanghai","board":true,"webhooks":[]}}'
./board get /api/projects/1/reminders
```

The scheduler checks for due rules every second. A transaction records each unique `(event_id,target)` and the next run before delivery. On restart, only the latest missed occurrence is queued. Older, unattempted targets are marked skipped. Failed deliveries retry with exponential backoff from five seconds to one hour. Requests time out after six seconds, follow no redirects and require a 2xx response. The UI shows upcoming triggers and the latest 200 delivery records.

Each webhook POST sends JSON with `eventId`, `projectId`, `ruleId`, `title` and `due` in Unix seconds. The `Idempotency-Key` header carries the same event ID. Delivery is at least once. If the process stops after the receiver accepts a request but before the result is recorded, the receiver may see the same event again. Deduplicate by event ID before forwarding to Slack or a calendar.

## Building for macOS and Linux

Use Go 1.26.12 or a compatible newer version, Node.js and npm. See the [tested versions](VALIDATION.md). The lockfiles are `go.mod`, `go.sum`, `web/package.json` and `web/package-lock.json`. Build the web assets before running Go commands in a fresh checkout.

```sh
make build
# Equivalent steps
(cd web && npm ci && npm run build)
CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-s -w" -o board .
```

The executable embeds `web/dist`, the translation catalogs and time zone data. It runs without Go, Java, Node.js, a system SQLite library or a separate web directory. Outbound HTTPS needs system CA certificates and DNS. Reuse the same frontend build for Mach-O on macOS and static ELF on Linux.

```sh
mkdir -p bin
for target in darwin-arm64 darwin-amd64 linux-arm64 linux-amd64
do
  GOOS="${target%-*}" GOARCH="${target#*-}" CGO_ENABLED=0 \
    go build -buildvcs=false -trimpath -ldflags="-s -w" -o "bin/board-$target" .
done
```

## One-time H2 import

The importer supports AI Project Board 4.0.0 with the Flyway V17 schema. Start from a consistent ZIP backup produced by the legacy system. Conversion requires a JDK and matching H2 JDBC driver. Tests used JDK 27 and H2 2.5.252 from the legacy JAR. Run from the repository root with `BOARD_JAR` and `BACKUP_ZIP` set.

```sh
umask 077
work=$(mktemp -d)
unzip -p "$BOARD_JAR" 'BOOT-INF/lib/h2-*.jar' > "$work/h2.jar"
java -cp "$work/h2.jar" migration/Export.java "$BACKUP_ZIP" "$work/board.export.json"
./board import -data "$work/rehearsal" "$work/board.export.json"
./board check -data "$work/rehearsal"
TRACKER_DATA="$work/rehearsal" TRACKER_ADDR=127.0.0.1:18739 ./board start -paused
TRACKER_URL=http://127.0.0.1:18739 ./board overview
# Optional when both instances are local and readable
python3 migration/compare.py --old 18727 --new 18739
./board stop -data "$work/rehearsal"
```

The exporter reads a temporary, read-only copy as user `sa` with an empty password unless `H2_PASSWORD` is set. The intermediate format is `tracker-h2-v1` with the allowlist in [columns.txt](migration/columns.txt). Import requires an empty database. The transaction verifies every exported field by original ID, record counts and foreign keys. It preserves projects, tasks, dependencies, progress, decisions, history, blockers, evidence, checks and acceptance logs. The original `sort_order` initializes display order and claim priority. Legacy timestamps retain their original local text.

The optional API comparison covers active projects and up to 30 published entries per project. Database verification covers all exported records. Freeze legacy writes for the final backup, import into a fresh persistent directory and verify with `-paused`. Reusing the old address keeps project bookmarks valid. Keep rehearsal data and production data separate.

## SQLite backup, recovery and server migration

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

1. Rehearse recovery with a live backup. Keep the destination scheduler paused and prevent client writes. Compare projects, tasks, evidence, rules, next runs and outstanding retries.
2. Freeze client writes. Stop the old instance and disable automatic restarts. Make a fresh final backup to capture changes since the rehearsal.
3. Stop the rehearsal and restore the final backup into another empty directory. Configure the token, webhook allowlist and HTTPS endpoint. Run `check` and verify the paused instance.
4. Confirm the old scheduler is stopped. Restart the destination without `-paused`, switch clients and check deliveries. Keep one active scheduler.
5. For rollback, stop the new instance first. If it accepted writes or delivered reminders, back it up and reconcile changes before switching back.

## Components and tests

`QuestBoard` renders tasks, `QuestDetail` shows the detail panel and `QuestLog` displays history. The name refers to the quest counter in *Monster Hunter*. Select the sidebar logo to read the story. The board uses a moss-green emblem, violet corners on active tasks and a camp illustration. See [artwork and attribution](NOTICE.md).

QuestCounter is a single-user service with a CLI. Scope excludes a full MCP server, role-based permissions, repository browsing and scanning, and workflow design. In-process reminders are delivered sequentially and suit a small number of personal rules.

```sh
make build
go test -race ./...
go vet ./...
(cd web && npm test)  # Requires Chrome
python3 scripts/restart_test.py
python3 scripts/measure.py
```

Tests use temporary data directories and loopback receivers. The Go race detector needs a native C toolchain. Run `./board licenses` to read third-party notices.
