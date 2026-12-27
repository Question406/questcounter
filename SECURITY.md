# QuestCounter security reports

## Private reporting

Do not post exploit details, credentials, webhook URLs, databases, claim files or profiles in public issues. Contact the [maintainer](https://github.com/Question406) privately using a contact method listed on their profile. If a private channel is unavailable, open a [contact request](https://github.com/Question406/questcounter/issues/new) with the title “Private security contact requested” and no technical details. Wait for a private channel before sending a report.

Include the affected release or commit, platform, impact and minimal reproduction using synthetic data. For installed builds, `board version` describes the executable and `board status` describes the connected service. Redact private addresses and tokens.

## Deployment checks

Keep the board on loopback or behind an authenticated TLS endpoint. Use separate credentials for the board and the optional [diagnostics listener](docs/operations.md#monitoring-and-profiling). Disable profiling when it is no longer needed. Treat snapshots and profiles as sensitive data. Review the [upgrade procedure](README.md#sqlite-backup-and-recovery) before replacing a live binary.
