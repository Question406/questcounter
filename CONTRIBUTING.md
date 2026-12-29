# Contributing to QuestCounter

## Development setup

Use the Go version in [go.mod](go.mod), Node.js 26, npm and Python 3.11 to reproduce the local checks. Install Chrome for the full browser suite. Keep synthetic databases, claim files and webhook targets separate from any real board. Use a fresh temporary directory for `TRACKER_DATA` and clear `TRACKER_URL` and service credentials before running a development server.

| Command | Result |
| --- | --- |
| `make build` | Install locked UI dependencies and embed the production UI in `./board`. |
| `make dev` | Run Vite against an existing test server. Set `TRACKER_DEV_PROXY` to change the default loopback backend on port 18728. |
| `make test-go` | Exercise internal Go packages without a UI build. |
| `make fmt` | Apply gofmt and goimports to Go source files. |
| `make fmt-check` | Print the formatting diff and fail if any changes are needed. |
| `make lint` | Check formatting, run go vet and golangci-lint, type-check the UI and tests and build the UI. |
| `make vuln` | Scan Go packages with govulncheck and the Go vulnerability database. |
| `make check` | Build and lint, check modules, run the Go race detector, Python tooling tests, frontend unit tests and version integration test. |
| `make browser` | Rebuild and run all Playwright scenarios with isolated boards. |
| `make coverage` | Write the internal Go coverage profile, HTML report and Markdown summary to `bin/`. |
| `make bench` | Measure searches and board snapshots on 10,000 synthetic tasks, plus reminder scheduling. |
| `make fuzz FUZZTIME=30s` | Fuzz reminder previews, relative deadlines and snapshot imports for 30 seconds each. |
| `make upgrade-check` | Exercise upgrade, failure rollback, backup and import fixtures without cached test results. |
| `make openapi` | Export the current HTTP contract to `bin/openapi.json`. |

## Go tools and coverage

On macOS and Linux (amd64 and arm64), the first formatting or lint check downloads golangci-lint into `bin/tools/`. The [installer](scripts/install-linter.sh) verifies a pinned SHA-256 digest for each platform. To use a preinstalled copy, pass its absolute path in `LINTER`. The [configuration](.golangci.yml) checks HTTP response bodies, SQL rows and SQL resources alongside the standard linters. The [Makefile](Makefile) pins govulncheck separately from application dependencies.

To compare two revisions locally, run `make coverage` at the base revision and save `bin/coverage.out` outside the checkout. At the new revision, run `make coverage COVERAGE_BASE=/path/to/base.out`. Use the same Go toolchain and platform for both runs. Open `bin/coverage.html` to inspect individual blocks.

## KaTeX dependency updates

The editor imports the KaTeX stylesheet directly. The Markdown plugins load the renderer through their own dependencies. Both must resolve to the same installation so the generated markup matches the CSS. The two [npm overrides](web/package.json) reference the direct `katex` pin because the plugins still request 0.16.x, which predates the [trust settings fix](https://github.com/KaTeX/KaTeX/security/advisories/GHSA-238p-pmpm-9mq7).

After changing the pin or either plugin, run the [CI audit](#continuous-integration) and `make build`, then run these checks from `web/`.

```sh
npm ls katex --all
npm test -- tests/shared/math.unit.spec.ts tests/shared/markdown.spec.ts
```

Remove an override once the corresponding plugin accepts the pinned version and a clean install still resolves a single renderer. Refresh the [bundled notices](NOTICE.md) from the repository root with `python3 scripts/notices.py`.

## Continuous integration

[Checks](.github/workflows/checks.yml) runs on branch pushes, pull requests and manual dispatches. The `check` job first runs [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) on the production and development dependencies in `web/package-lock.json`. A finding of low severity or higher fails the job. Run the same check from the repository root without installing packages.

```sh
(cd web && npm audit --package-lock-only --include=dev --audit-level=low)
```

After the audit passes, `check` runs `make check vuln openapi` and compares Go statement coverage. The separate `browser` job runs the entire Playwright suite with Chromium on synthetic boards. CI rejects focused tests. If a browser test fails, download `playwright-failures` for screenshots and traces. CI retains artifacts for seven days.

[Dependabot](.github/dependabot.yml) checks Go modules, npm packages and GitHub Actions weekly. It groups minor and patch updates by ecosystem and proposes major updates individually. Review each change and the CI results before merging.

## Pull requests

1. Explain the user-visible change, link the issue and list the checks you ran. Keep unrelated work in separate commits. Use descriptive English commit titles because the release notes include them.
2. Follow the [package boundaries](README.md#go-packages-and-source-layout) and [frontend modules](README.md#frontend-feature-modules). Update the command catalog, [translations](docs/localization.md) and tests when behavior changes.
3. Add numbered migrations instead of editing a shipped migration. Include an upgrade fixture and test rollback. Verify backups, claim ownership and scheduler behavior on a disposable copy.
4. Review golden diffs as public contract changes. To refresh the CLI fixture after reviewing a command change, run `make build`, then `./board completion fish > internal/cli/testdata/completion.fish.golden`.
5. For dependency changes, regenerate [notices](NOTICE.md) and inspect the diff. Exclude credentials, real projects, exported boards and private screenshots.

## Release checks

Use the [Release preview](README.md#publishing-a-github-release) to test packaging and upgrade behavior. Only maintainers should push version tags.
