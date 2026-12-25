# QuestCounter validation and resource measurements

## Language packs and theme controls

Verification on 2026-12-24 used an isolated checkout, synthetic records and separate data directories. The production web build passed TypeScript and Vite checks with Go 1.26.12, Node.js 26.15.1 and npm 11.21.3 available.

| Check | Observed result |
| --- | --- |
| `go test -race -count=1 -v ./...` | All 12 tests passed, including catalog parity, CLI language selection, mixed-language progress dates and same-day tie breaking. |
| `go vet ./...` and `go mod verify` | Both passed. |
| `cd web && npm test` | Nine Chrome scenarios passed. They cover board operations, keyboard and pointer moves, conflicts, reconnection, publishing, reminders, layout controls, sign-in preferences and switching tabs without losing a draft. |
| Browser preferences | The browser chose English and dark mode on first use in an English dark-mode context. Explicit light and dark choices survived reloads. Numeric preferences and malformed settings were exercised. |
| Layout and dates | English board previews were checked at 1480, 390 and 320 CSS pixels. The header, tabs and toolbar fit their containers. A January 10 deadline remained on January 10 in the Los Angeles time zone. |
| CLI examples | The README workflow ran against an empty temporary database. All three locale settings showed the same published evidence and completion counts. |
| `python3 scripts/restart_test.py` | Two projects, two recent events and four targets. A retry after HTTP 503 reused the original event ID and succeeded. |

[Light board](docs/questboard.png) · [Dark board](docs/questboard-dark.png) · [Translation checks](docs/localization.md)

## Version 1.1.0 branding and upgrade

The 2026-12-23 retest used macOS 27.2 on an Apple M5 Pro and the build settings below. It covered the new icon, the name origin dialog, the empty state and completion feedback.

- Nine Go race tests, static analysis and dependency verification passed. The new cases covered reuse of the legacy data directory, fresh installations, the port file and environment overrides.
- Five Chrome scenarios covered dragging, task editing, concurrent conflicts, live updates, reminders, narrow screens, themes and branding.
- The upgrade from 1.0.0 used `./board backup` and an executable replacement on the existing port. All 12 application tables matched row by row. Integrity, foreign keys, CLI output and scheduler state were checked. All five files served over HTTP matched the production build byte for byte.
- macOS arm64 and Linux amd64 passed the two-project, four-target restart and recovery test. The Linux executable matched its SHA-256 checksum after transfer. The target returning HTTP 503 initially succeeded on retry with the same event ID. The other three targets received one delivery each.
- The production frontend totaled 560,012 bytes, or 172,686 bytes when compressing files individually with gzip. RSS sampling used the 1.0.0 procedure.

| Platform | Executable bytes | Idle RSS | Highest sample during a reminder |
| --- | ---: | ---: | ---: |
| macOS arm64 | 11,886,994 | 16,736 KiB | 17,376 KiB (37 samples) |
| macOS amd64 | 12,475,776 | Cross-compiled | Mach-O format checked |
| Linux amd64 | 12,468,386 | 12,688 KiB | 13,144 KiB (24 samples) |
| Linux arm64 | 11,927,714 | Cross-compiled | Static ELF format checked |

## Version 1.0.0 build and H2 migration rehearsal

The 2026-12-23 tests used isolated directories and loopback receivers. The legacy board was read-only. Import started from an existing consistent backup.

### Build environment and artifacts

| Platform | Executable bytes | Verification |
| --- | ---: | --- |
| macOS arm64 | 11,886,994 | Full run on macOS 27.2, Apple M5 Pro |
| macOS amd64 | 12,471,664 | Cross-compiled, Mach-O checked |
| Linux amd64 | 12,464,290 | Deployed on Ubuntu 22.04.5 LTS, Linux 6.8.0-124-generic, AMD Ryzen Threadripper PRO 3955WX |
| Linux arm64 | 11,862,178 | Cross-compiled, static ELF checked |

The toolchain used Go 1.26.12, Node.js 26.15.1, npm 11.21.3 and Vite 8.4.5. Every build used `CGO_ENABLED=0`, `-buildvcs=false`, `-trimpath` and `-ldflags="-s -w"`. The web build used `npm ci` and production settings. HTML, SVG, CSS and two JS files totaled **555,137 bytes**. The sum of individually gzipped sizes was 170,847 bytes. The files fetched through the Linux tunnel matched the local build. The Linux amd64 executable checksum matched after transfer.

### Process memory

| Host | Idle RSS | Highest sample during a reminder |
| --- | ---: | ---: |
| macOS arm64 | 16,368 KiB (15.98 MiB) | 16,896 KiB (16.50 MiB) |
| Linux amd64 | 12,624 KiB (12.33 MiB) | 13,068 KiB (12.76 MiB) |

`python3 scripts/measure.py` started an isolated process with one synthetic project and no browser. After five idle seconds, the measurement used the median of five `ps` RSS readings. A past-due one-time rule targeted the inbox and a local HTTP receiver. The receiver waited 250 ms and returned 204. Samples were taken about every 20 ms plus the time to run `ps`, with a final reading 150 ms after receipt. The two hosts produced 41 and 23 readings respectively. Both targets reported delivery. These maxima describe only the sampled workload.

### Functional coverage

| Area | Results |
| --- | --- |
| Go | Eight tests passed with the race detector, plus vet and module verification. Coverage included cycles, rollback, priority, claim tokens, evidence, concurrent writes, origin checks, cookies, daylight saving time, delivery, import and restore. |
| Browser | Five scenarios passed with Chrome 159.0.8154.113 and Playwright 1.66.1. They covered creation, editing, reordering, cross-column moves, empty columns, keyboard cancellation, filters, refresh, visible fields, column widths and compact mode. |
| Concurrency | Incomplete dependencies, invalid transitions and missing evidence or blockers produced feedback. Concurrent edits retained drafts. Reconnecting fetched CLI changes. A concurrent write during a drag returned HTTP 409 and restored server ordering. |
| Navigation and language | At 1536×940 and 390×844, deep links survived reload. Closing details preserved filters and horizontal scrolling. Both Chinese variants, English and persisted dark mode passed. |
| Progress and reminders | A draft published from the web appeared in the CLI overview. Inbox scheduling, delivery history and read state passed. |
| Restart | macOS and Linux ran `scripts/restart_test.py`. Two projects used alternate-day and weekday schedules. Each recovered its latest missed event. One of four targets first returned 503. After online backup and recovery into a fresh directory, the successful webhook had one request and the retried webhook had two with the same event ID. |
| Remote access | The temporary Linux amd64 instance used one executable, a private directory, a token and SSH forwarding. Unauthenticated API requests returned 401. Chrome and CLI on the Mac exercised creation, links, SSE conflict feedback, draft recovery, saving, rereading and refresh. Integrity and foreign keys were verified after shutdown. |

### H2 import and recovery

JDK 27 and H2 2.5.252 generated `tracker-h2-v1` from an isolated ZIP copy. The importer used a column allowlist and checked every exported field against its original row ID. A backup was restored to another empty directory. After integrity and foreign key checks, the APIs were compared with scheduling paused.

| Record type | H2 export | Restored SQLite | Compared fields |
| --- | ---: | ---: | --- |
| Projects | 7 | 7 | ID, name, state, description |
| Tasks | 10 | 10 | ID, title, description, state, version, assignee, category, priority |
| Prerequisites | 1 | 1 | Task and prerequisite IDs, waiting lists |
| Published progress | 7 | 7 | ID, kind, title, content, source, revision |
| Task history | 10 | 10 | ID, task reference, previous and new state, note |

The source backup contained no decisions, completion evidence, checks or blocks. Synthetic records verified decision sources, evidence and check relationships, blockers and blocking tasks. Orphaned references and repeated imports were rejected. The rehearsal left the live instance unchanged.
