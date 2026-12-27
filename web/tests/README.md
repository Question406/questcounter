# QuestCounter web tests

From the repository root, run `make browser` to build the UI and CLI and run the full suite. Browser tests need Chrome installed and Go on `PATH`. Set `CHROME_CHANNEL` to use a different Playwright browser channel or `GO` to select a Go executable.

## Type checks and unit tests

From `web/`, install dependencies with `npm ci`. Run `npm run typecheck` to check [browser code](../tsconfig.json) separately from [test and tool code](tsconfig.json). The browser compilation excludes Node globals. Run `npm run test:unit` for the logic and import checks without launching Chrome or starting a server.

## Running selected tests

After `make build`, run these commands in `web/`. Rebuild after editing application code so the test server and CLI use the same assets.

```sh
npm test -- --list
npm test -- tests/features/reminders/
npm test -- tests/features/board/drag.spec.ts
npm test -- tests/state/
npm test -- --fully-parallel --workers=2
```

The [Playwright configuration](../playwright.config.ts) runs one worker by default. To save the optional documentation screenshots, point `TRACKER_SHOTS` at a directory outside the checkout.

## Test locations

Follow the [source tree](../src/) and put each scenario under the feature that owns the behavior.

- [architecture](architecture/) checks layer boundaries, cycles and reachability across TypeScript and TSX modules.
- [api](api/) covers HTTP response handling and safe retries for creation receipts.
- [state](state/) covers deep links and snapshot refresh during navigation.
- [app](app/) checks release version consistency, navigation, undo, language and theme preferences.
- [features](features/) mirrors the [feature directories](../src/features/). For example, [reminders](features/reminders/) covers rule editing, pickers and time zones.
- [shared](shared/) covers draft synchronization, Markdown and attachments.
- [lib](lib/) covers calendar arithmetic and date validation.
- [support](support/) contains shared fixtures, controls and screenshots.

For pure logic, use `*.unit.spec.ts` beside the relevant browser tests. Import `test` and `expect` from `@playwright/test` and source modules through `@/`. These tests need only the installed frontend dependencies.

## Browser test isolation

Import `test` and `expect` from [support/fixtures.ts](support/fixtures.ts). Each worker builds the [Go test host](support/server.go) once. Each scenario gets a fresh loopback listener, SQLite database, scheduler and CLI claim directory. Playwright closes the browser context before stopping the host. The host removes its temporary data on exit.

Use the `board` fixture to create synthetic records with `call`, open a project with `open`, and check results with `cli`. Use the same fixture for all pages in a multi-client test. Keep locale, time zone and viewport overrides local to the scenarios that need them. Put feature-specific helpers beside their tests, as in [board/lanes.ts](features/board/lanes.ts).
