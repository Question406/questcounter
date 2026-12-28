# QuestCounter validation and resource measurements

## Internal package coverage

The README badge records the [measured baseline](https://github.com/Question406/questcounter/commit/0a4ce13b6cfab2182c499c7041041363453b0728) on macOS arm64 with Go 1.26.12. `make coverage` covered 1,597 of 2,510 statements across `./internal/...` (63.63%), up 1.34 percentage points from [56f3796](https://github.com/Question406/questcounter/commit/56f37968936813f7e275e980260c03738a147fac). The calculation weights each block by the number of statements in the raw profile, including package-level function literals.

The [Checks workflow](https://github.com/Question406/questcounter/actions/workflows/checks.yml) reports actual coverage and changes in percentage points for the full suite of internal packages and for each package. Each run measures the base and the current revision on the same runner. A pull request uses its base commit, a push uses the previous branch tip and a new branch uses the merge base with the default branch. Manual runs use the first parent. When the base is unavailable or its tests fail, the report shows only current coverage. Changes are informational.

Download `developer-reports` for the Markdown summary, raw Go profile, HTML coverage report and OpenAPI document. See [local comparison instructions](CONTRIBUTING.md#go-tools-and-coverage).

## KaTeX rendering comparison

The [KaTeX 0.19.4 update](https://github.com/Question406/questcounter/commit/b9a1e9455fdb0b6d729b81bbfd6a3b1aa55efa97) was compared with [0.16.47 on main](https://github.com/Question406/questcounter/commit/901327ace626a257ff4f60bc9f886ddab75e86ec) in Chrome on macOS arm64. The comparison used the embedded production UI and synthetic task descriptions. Sixteen samples covered inline and display math, explicit line breaks, fractions, radicals, sums, integrals, matrices, aligned equations, mixed Chinese text and math, and wide expressions.

The English light view was 1360 px wide, Simplified Chinese dark was 375 px and Traditional Chinese light was 320 px. All 48 pairs of formula screenshots were byte-identical. Rendered dimensions, scroll extents and TeX annotations also matched. The [Markdown tests](web/tests/shared/markdown.spec.ts) check line breaks, MathML, fonts and link restrictions.

## Distribution and upgrade rehearsal

The [Linux preview for d873f4b](https://github.com/Question406/questcounter/actions/runs/52094611338) used the test version `v1.7.0-rc.1`. It verified the previous stable download, restored a 1.6.0 snapshot into the candidate, checked availability and authenticated diagnostics, restored a scheduled snapshot and verified all seven entries in the checksum manifest. The generated OpenAPI 3.0 document covers 73 paths. The SPDX inventory includes both the Go and npm dependencies.

The preview built Linux amd64 and arm64 images. It recreated an amd64 container and read back the same synthetic project from its persistent volume. The macOS arm64 formula installation also ran in a temporary prefix, including the alias and three shell completions. Attestations, the public release, registry pushes and tap writes are restricted to tag jobs and were skipped.

Locally, all 66 Playwright tests passed on macOS arm64. The schedule, date and import fuzz targets completed short exploratory runs. Use the [contributor commands](CONTRIBUTING.md#development-setup) for longer fuzz runs, repeatable benchmarks and migration tests.

## Version 1.6.0 release checks

Version 1.6.0 includes the Go, React and TypeScript refactors tested under 1.5.1. The SQLite schema remains at version 14. The [release test](web/tests/app/release.spec.ts) compares the running service's `/api/health` response with `web/package.json` and both root version fields in `web/package-lock.json`. It detected a deliberate mismatch between the 1.6.0 frontend and the 1.5.1 service.

## Version 1.5.1 React and TypeScript refactor

A clean archive of [db52811](https://github.com/Question406/questcounter/commit/db528115366ef31588cd1e41059912506a0baf9f) passed `make browser` on macOS arm64 with Go 1.26.12, Node.js 26.15.1 and npm 11.21.3. All 40 Chrome scenarios and 25 unit tests passed. The production assets matched the development checkout's production build byte for byte. All 56 Go tests passed under the race detector. Module verification and `go vet` passed.

The [import checks](web/tests/architecture/imports.unit.spec.ts) reached all 146 TypeScript and TSX source modules without cycles or layer violations. The browser and test configurations passed separate type checks. In a Vite development session, React Strict Mode mounted the connection twice and left a single live event stream. A task created from another client appeared on the open board.

The visual comparison used a fixed clock and the same synthetic project as the [preceding build](https://github.com/Question406/questcounter/commit/e5c70cea197ec151c88155e24d02c472e3a24176). It covered the overview, board, task details, daily plan, reminder list and rule editor in English light at 1360 px, Simplified Chinese dark at 375 px and Traditional Chinese light at 320 px. Seventeen of 18 pairs were pixel-identical. Four pixels on the 375 px board differed by one level on a 0–255 channel scale.

The production lockfile dropped two direct Base UI packages and three transitive packages. The board JavaScript chunk decreased from 79,231 to 69,842 bytes before compression. Across all JavaScript chunks, the sum of individual gzip sizes changed from 374,216 to 375,508 bytes. These totals include lazily loaded pages.

## Version 1.5.1 Go package refactor

All 56 Go tests passed with the race detector on macOS arm64, including all 50 original tests. The six additions cover CLI configuration isolation, rollback, cancellation and unexpected panics, creation receipts, HTTP reads and malformed commands. A reminder preview without a rule now returns HTTP 422 with the code `rule` before task dispatch. Both `go vet` and `go mod verify` passed. A fresh checkout ran `make test-go` without a frontend build.

The compatibility check opened a synthetic database created by the preceding build. Retrying both creation requests left one project, two tasks and one dependency. The original claim still authorized a task edit. The SQLite integrity and foreign key checks passed. All 14 migration files, the CLI tool list and the license output matched the preceding build byte for byte.

A clean `make browser` passed 40 Chrome scenarios and six frontend unit tests using temporary SQLite files and loopback test servers. The compiled frontend was byte-identical. The board executable also built for macOS and Linux on arm64 and amd64.

## Version 1.5.1 frontend modules

The refactored frontend passed all 40 Chrome scenarios and six tests for capture parsing, calendar arithmetic, reminder time zones and experiment templates. The browser tests used a temporary SQLite database and an isolated loopback test server. The batch editor scenario also passed three consecutive runs, each with a fresh database. All 50 Go race tests passed, along with static analysis and module verification. The CLI tool list and third-party notices matched 1.5.0 byte for byte.

Tracing static and dynamic imports, CSS references and assets from [main.tsx](web/src/main.tsx) reached all 125 source files without cycles. All 13 production stylesheets matched the 1.5.0 build byte for byte. For a visual comparison, both builds used the same synthetic board and fixed clock. Ten states were captured in each of three configurations (Simplified Chinese light at 1360 px, English dark at 375 px and Traditional Chinese dark at 320 px). Of 30 pairs, 26 were pixel-identical. Each remaining pair differed by four pixels, with a maximum channel difference of 4 on a 0–255 scale.

## Version 1.5.0 workspace features

The feature build passed all 48 Go tests under the race detector, static analysis and module verification. The browser run used an isolated HTTP test server and a temporary SQLite database. All 40 Chrome scenarios and both parser tests passed. Coverage includes undo across navigation, browser-native text undo, grouped edits, reminder replacement, saved filters, calendar navigation at 320 pixels, two independent draft clients, standalone app metadata and offline recovery. The notification test intercepts the browser notification API. File tests upload a synthetic screenshot and CSV, render math and code locally, and check that remote images and active markup stay inert.

The upgrade fixture starts at schema 11 with a recorded experiment, pinned reference and weekly draft. Schema 14 preserves them. The backup test checks draft content, view settings and binary attachment bytes in the snapshot. The undo journal stays on the running connection.

### Go package layout and build checks

After moving the entry point to [cmd/board](cmd/board/), all 50 Go tests passed under the race detector, including new checks for backup destinations and loopback access. The full 40-scenario Chrome suite and both parser tests passed again. The `tools` and `licenses` outputs matched the feature build byte for byte. A clean `make build` and cross-compilation produced executables for macOS and Linux on arm64 and amd64. The native tests ran on macOS arm64.

## Version 1.4.0 research workspace

The production build, all 39 Go tests under the race detector, static analysis and module verification passed. The browser suite passed 32 Chrome scenarios plus two deterministic parser tests. Chrome used an isolated Go HTTP test server, temporary SQLite data and local test receivers. The new scenarios cover source navigation, experiment revisions, archived runs, project-specific reports, concurrent draft edits, Markdown downloads, resource types and the six-view picker at 320 pixels.

The upgrade test opens a schema 7 database with a pinned task, completed checklist item, active feedback reminder and a published decision. The upgrade through schema 11 preserves those records and the next reminder time. Other tests cover separate project scopes, creation retries, invalid references, stale versions, explicit next steps, health signals, date-only experiment records and a seven-day window that crosses a daylight saving time change.

## Version 1.3.0 planning, follow-ups and search

The production web build, all 32 Go tests under the race detector, static analysis and module verification passed. Playwright passed 24 Chrome scenarios and two deterministic parser tests. The browser run used an isolated Go HTTP test server with a temporary SQLite database. Tests covered light and dark themes, narrow touch layouts, keyboard navigation, both command shortcuts, English and Chinese capture, and returning to the selected planning date.

The upgrade test starts with a claimed task in schema 5. It verifies that schema 6 adds empty plans and checklists, schema 7 adds task alerts, and the original credential still works after a plan and a checklist item are saved. Other tests exercise ordering across projects, stale versions, creation retries, invalid time zones, rescheduling, duplicate scheduler ticks and clearing resolved inbox entries.

## Version 1.2.5 cross-device task editing

Chrome edited a description and due date after the CLI claimed a task. The CLI kept its claim and recorded a blocker. Chrome then edited the blocked task without a transfer. A second owner's task still required a handoff. The API tests cover disabled sharing, stale versions, protected fields, claim retention and restricted workflow actions.

The production build, 21 Chrome scenarios, 27 Go tests under the race detector, static analysis and module verification passed. SQLite remains at schema version 5.

## Version 1.2.4 default assignees

The browser and CLI used the same configured name with a fresh test database. A task created without an assignee inherited the name, an explicit replacement appeared on the board, and a new progress entry included the owner. The claim dialog kept an existing assignee and used the default for unassigned work. The template checks cover all three languages.

The production web build, 20 Chrome scenarios, 25 Go tests under the race detector, static analysis and module verification passed. The tests include retries across configuration changes, compatibility with older creation receipts, explicit blanks and automatic claims that skip other owners. SQLite remains at schema version 5.

## Version 1.2.3 picker focus

A Chrome regression test presses Escape as soon as focus enters each of the five reminder pickers. On 1.2.2 this could close the editor as well. The fix kept the editor open and returned focus to the appropriate row for the date, time, repeat, zone and notification settings. Five consecutive runs passed in a 375 × 744 viewport.

All 19 Chrome scenarios and all 22 Go tests under the race detector passed. The production build, static analysis, module verification and retry test also passed.

## Version 1.2.2 reminder and task pickers

The same weekly reminder in desktop Chrome measured 496 × 398 CSS pixels with all pickers closed, down from 748 × 742 in 1.2.1. The date, time, repeat, time zone and notification rows open independently. The measurements use synthetic data and the same English title.

The TypeScript and Vite build, all 18 Chrome scenarios and all 22 Go tests under the race detector passed. The new cases check switching between open pickers, incomplete date and time input, keyboard focus, invalid recipients, and a Traditional Chinese touch screen at 320 × 568. The clock and calendar fit that viewport without scrolling their outer panels. The browser tests also cover Simplified Chinese, English, light and dark themes.

Module verification, static analysis and the restart test passed. A local receiver returned HTTP 503, then HTTP 204 on retry with the original event ID. The database remains at schema version 5.

[Reminder editor](docs/reminder-preview.png) · [Calendar](docs/reminder-calendar.png) · [Weekly schedule](docs/reminder-repeat.png) · [Local and scheduled times](docs/reminder-dark.png) · [Task properties](docs/task-editor.png)

## Version 1.2.1 selection controls

The production TypeScript and Vite build passed. All 16 Chrome scenarios passed with synthetic project data. The selection tests exercise calendar navigation over February 29, recent assignees, searchable task references, keyboard selection, hour and minute columns, localized city and UTC offset search, a separate first run, and persisted rule values. Screens included 320 and 360 CSS pixel viewports in Chrome. The tests also cover switching languages and themes.

All 22 Go tests passed under the race detector. Static analysis, module verification and the loopback retry test passed. The SQLite schema remains at version 5.

[Reminder calendar](docs/reminder-calendar.png) · [Dark theme](docs/reminder-dark.png) · [Task editor](docs/task-editor.png) · [Board filter](docs/board-filter.png)

## Version 1.2.0 workflows and SQLite upgrade

The December 2026 release was built with Go 1.26.12 and the production TypeScript and Vite build. All application tests used isolated storage. Webhook tests targeted loopback receivers.

| Check | Observed result |
| --- | --- |
| `go test -race -count=1 -v ./...` | All 22 tests passed. Coverage includes rolling back a failed upgrade, replaying creates, old and removed destinations, pausing during dispatch, inbox snoozes, recurrence previews, task handoffs, deadline changes, corrections and upgrades. |
| `go vet ./...` and `go mod verify` | Both passed. |
| `cd web && npm test` | All 14 Chrome scenarios passed. Tests include a lost creation response, concurrent edits, cross-device claims, weekly scheduling, channel defaults, draft protection, archive and restore, narrow viewports, languages and both themes. |
| `python3 scripts/restart_test.py` | A local receiver returned HTTP 503 and then HTTP 204 on retry. The event ID stayed the same across recovery. |
| Upgrade rehearsal | The Linux amd64 executable matched its transfer checksum. An isolated, paused instance upgraded a restored schema 1 backup to schema 5. The original columns in all 12 tables matched, comparing reminder settings and resolved targets separately. SQLite integrity, foreign keys and API counts passed. |

[Reminder editor and upcoming runs](docs/reminder-preview.png)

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

- Nine Go race tests, static analysis and dependency verification passed. The new cases covered data directory selection, fresh installations, the port file and environment overrides.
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

## Version 1.0.0 builds and performance

The 2026-12-23 tests used isolated directories and loopback receivers.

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
| Go | Eight tests passed with the race detector, plus vet and module verification. Coverage included cycles, rollback, priority, claim tokens, evidence, concurrent writes, origin checks, cookies, daylight saving time, delivery and SQLite recovery. |
| Browser | Five scenarios passed with Chrome 159.0.8154.113 and Playwright 1.66.1. They covered creation, editing, reordering, cross-column moves, empty columns, keyboard cancellation, filters, refresh, visible fields, column widths and compact mode. |
| Concurrency | Incomplete dependencies, invalid transitions and missing evidence or blockers produced feedback. Concurrent edits retained drafts. Reconnecting fetched CLI changes. A concurrent write during a drag returned HTTP 409 and restored server ordering. |
| Navigation and language | At 1536×940 and 390×844, deep links survived reload. Closing details preserved filters and horizontal scrolling. Both Chinese variants, English and persisted dark mode passed. |
| Progress and reminders | A draft published from the web appeared in the CLI overview. Inbox scheduling, delivery history and read state passed. |
| Restart | macOS and Linux ran `scripts/restart_test.py`. Two projects used alternate-day and weekday schedules. Each recovered its latest missed event. One of four targets first returned 503. After online backup and recovery into a fresh directory, the successful webhook had one request and the retried webhook had two with the same event ID. |
| Remote access | The temporary Linux amd64 instance used one executable, a private directory, a token and SSH forwarding. Unauthenticated API requests returned 401. Chrome and CLI on the Mac exercised creation, links, SSE conflict feedback, draft recovery, saving, rereading and refresh. Integrity and foreign keys were verified after shutdown. |
