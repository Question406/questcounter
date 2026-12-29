# QuestCounter configuration and diagnostics

## CLI commands and completion

`board version` prints the local release, target OS, CPU, Go compiler, source commit and commit timestamp. The timestamp describes the source revision so identical inputs can produce identical binaries. Builds without Git metadata may report `unknown`. Use `board status` to identify the connected server. `board doctor` checks readiness without changing records, following redirects or printing the configured URL or credentials.

Run `board --help` or `board backup --help` for usage. To enable completion for a session, use the command for your shell. Initialize Zsh completion with `autoload -Uz compinit && compinit` first if needed.

| Shell | Command |
| --- | --- |
| Bash | `source <(board completion bash)` |
| Zsh | `source <(board completion zsh)` |
| Fish | `board completion fish | source` |

## Configuration precedence

Run `board --config /path/to/board.json serve` or set `TRACKER_CONFIG` to an explicit file path. Without either setting no configuration file is loaded. Put command options after the subcommand. Flags override environment variables, which override JSON, which overrides defaults. Unknown JSON keys fail validation. The server never reads a bearer token from the file. Set the board token, admin token and webhook allowlist separately in the service environment.

```json
{
  "address": "127.0.0.1:18728",
  "logFormat": "json",
  "logLevel": "info",
  "backupEvery": "24h",
  "backupKeep": 7
}
```

| JSON | Environment | Command option or usage |
| --- | --- | --- |
| `data` | `TRACKER_DATA` | `-data` on local service and storage commands |
| `address` | `TRACKER_ADDR` | `-addr` accepts `unix` or an IP and port. Defaults to the local port file or loopback port 18728. |
| `url` | `TRACKER_URL` | Client destination, overrides the address for HTTP clients |
| `paused` | `TRACKER_PAUSED` | `-paused` disables reminders and scheduled backups |
| `defaultAssignee` | `TRACKER_DEFAULT_ASSIGNEE` | `-default-assignee` |
| `sharedDetailsOwner` | `TRACKER_SHARED_DETAILS_OWNER` | `-shared-details-owner` |
| `logFormat` | `TRACKER_LOG_FORMAT` | `-log-format text` or `json` |
| `logLevel` | `TRACKER_LOG_LEVEL` | `-log-level debug`, `info`, `warn` or `error` |
| `backupEvery` | `TRACKER_BACKUP_EVERY` | `-backup-every 24h` |
| `backupKeep` | `TRACKER_BACKUP_KEEP` | `-backup-keep 7` |
| `backupDir` | `TRACKER_BACKUP_DIR` | `-backup-dir /path/to/backups` |
| `adminAddress` | `TRACKER_ADMIN_ADDR` | `-admin-addr 127.0.0.1:18730` |
| `pprof` | `TRACKER_PPROF` | `-pprof` on the admin listener |

## Unix socket access

On Linux and macOS, set `"address": "unix"`, use `TRACKER_ADDR=unix`, or pass `-addr unix` to `serve` or `start`. The HTTP listener uses `http.sock` (mode `0600`) in the selected data directory. The separate `control.sock` handles shutdown. The optional admin listener keeps its own address.

The service account must own the directory. Use mode `0700` and a short local path to stay within the OS socket path limit. A symlink as the data directory or at `http.sock` is rejected. Startup checks for an active socket before reclaiming a stale one.

On the server, start the service with a private directory. The following commands assume the default data directory and no client URL override.

```sh
./board serve -addr unix
```

In a second shell on the same host, select the same directory and transport for CLI requests. For a board without a token, curl can also read readiness directly.

```sh
TRACKER_ADDR=unix ./board doctor
TRACKER_ADDR=unix ./board status
curl --unix-socket "$HOME/.questcounter/http.sock" http://localhost/api/health/ready
```

For browser access, forward a loopback port from your workstation to the absolute socket path using SSH. Replace the account path and host with your own. The SSH server must allow stream-local forwarding.

```sh
ssh -NT -o ExitOnForwardFailure=yes -L 127.0.0.1:18728:/home/user/.questcounter/http.sock your-server
```

Open [the forwarded board](http://127.0.0.1:18728/) on the workstation. Use `TRACKER_URL=http://127.0.0.1:18728 ./board overview` there. The SSH account needs access to the socket. On a shared workstation, protect the forwarded port with a board token. Host and origin checks still apply. Set `TRACKER_TOKEN` on both sides when authentication is enabled.

An explicit `TRACKER_URL` or JSON `url` takes priority over socket mode for client commands. Direct socket clients store task credentials separately from HTTP clients. Keep using the same client and URL to finish previously claimed tasks.

## Verified snapshots

The backup interval defaults to `0` (disabled). A positive interval must be at least one minute. An enabled service takes a snapshot at startup and then on the configured interval. The default root is `backups` inside the board data directory. Each source path has its own subdirectory. Choose a destination that supports hard links and keep an independent off-host copy.

A snapshot must pass SQLite integrity and foreign key checks before rotation. The service keeps seven scheduled snapshots by default and prunes only older files following its timestamp naming convention. Store manual backups separately. A failed snapshot leaves prior copies intact. Test [restoration](../README.md#sqlite-backup-and-recovery) in an empty directory before relying on a backup.

## Monitoring and profiling

`GET /api/health` returns the service version and scheduler state even when the database is unavailable. `GET /api/health/ready` also reads the board database with a one-second timeout and returns HTTP 503 if unavailable. Both use the normal board access policy.

The server supplies `X-Request-ID` on each response. Match it to `request_id` in the log. Debug logging includes successful requests. Request logs use route patterns and omit query strings, bodies and credentials.

The optional admin listener requires a loopback IP and a distinct `TRACKER_ADMIN_TOKEN` of at least 24 characters. Send it in an HTTP bearer header. Never expose this port through the public board proxy.

- `GET /metrics` provides Prometheus status counters, a latency histogram, SQLite availability and connection waits, and reminder delivery and retry counts.
- `GET /debug/pprof/` and its profile routes additionally require `-pprof`. Enable profiling only during diagnosis. Treat profiles as sensitive.

## API reference

Run `board openapi` offline or request `GET /api/openapi.json` on the board. Both return OpenAPI 3.0 JSON. The command endpoints share the Go input type. Each operation describes which fields apply. Use `board tools <name>` for a shorter reference. The checks workflow also exports `bin/openapi.json`.
