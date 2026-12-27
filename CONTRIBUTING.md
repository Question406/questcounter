# Contributing to QuestCounter

## Development setup

Use the Go version in [go.mod](go.mod), Node.js 26 and npm. Install Chrome for the full browser suite. Keep synthetic databases, claim files and webhook targets separate from any real board. Use a fresh temporary directory for `TRACKER_DATA` and clear `TRACKER_URL` and service credentials before running a development server.

| Command | Result |
| --- | --- |
| `make build` | Install locked UI dependencies and embed the production UI in `./board`. |
| `make dev` | Run Vite against an existing test server. Set `TRACKER_DEV_PROXY` to change the default loopback backend on port 18728. |
| `make test-go` | Exercise internal Go packages without a UI build. |
| `make lint` | Check Go formatting, vet packages and type-check the UI and tests. |
| `make check` | Build and lint, check modules, run the Go race detector, Python release tests, frontend unit tests and version integration test. |
| `make browser` | Rebuild and run all Playwright scenarios with isolated boards. |
| `make coverage` | Write the internal Go package profile and HTML report under `bin/`. |
| `make bench` | Measure searches and board snapshots on 10,000 synthetic tasks, plus reminder scheduling. |
| `make fuzz FUZZTIME=30s` | Fuzz reminder previews, relative deadlines and snapshot imports for 30 seconds each. |
| `make upgrade-check` | Exercise upgrade, failure rollback, backup and import fixtures without cached test results. |
| `make openapi` | Export the current HTTP contract to `bin/openapi.json`. |

## Pull requests

1. Explain the user-visible change, link the issue and list the checks you ran. Keep unrelated work in separate commits. Use descriptive English commit titles because the release notes include them.
2. Follow the [package boundaries](README.md#go-packages-and-source-layout) and [frontend modules](README.md#frontend-feature-modules). Update the command catalog, [translations](docs/localization.md) and tests when behavior changes.
3. Add numbered migrations instead of editing a shipped migration. Include an upgrade fixture and test rollback. Verify backups, claim ownership and scheduler behavior on a disposable copy.
4. Review golden diffs as public contract changes. To refresh the CLI fixture after reviewing a command change, run `make build`, then `./board completion fish > internal/cli/testdata/completion.fish.golden`.
5. For dependency changes, regenerate [notices](NOTICE.md) and inspect the diff. Exclude credentials, real projects, exported boards and private screenshots.

## Release checks

The [Checks workflow](.github/workflows/checks.yml) attaches coverage and API documents to each successful run. Use the [Release preview](README.md#publishing-a-github-release) to test packaging and upgrade behavior. Only maintainers should push version tags.
