# QuestCounter distribution

## Release builds

The [release workflow](../.github/workflows/release.yml) accepts version tags and manual previews. A preview builds four executables, generates the Homebrew formula, OpenAPI document, SPDX inventory and SHA256SUMS, and exercises the Linux upgrade and container paths. The release artifact also includes the proposed notes. A preview does not publish a package, issue a public attestation or write to a tap.

For tags, the attestation job binds the release files to the workflow and signs an SPDX statement for the four programs. The release job checks the uploaded digests before publishing. Once the release exists, separate jobs distribute the container and optionally update the tap. Earlier versions, including 1.6.0, predate this packaging workflow.

After downloading an executable from a release with attestations, compare its hash with the corresponding SHA256SUMS entry and check the repository identity. For example, on Linux amd64 use the following commands.

```sh
sha256sum board-linux-amd64
gh attestation verify board-linux-amd64 --repo Question406/questcounter
```

The attestations identify the build workflow. The macOS executables do not have Developer ID signatures or Apple notarization.

## Homebrew distribution

Each release artifact includes `questcounter.rb`. The formula picks the architecture-specific raw executable, validates its hash and installs `board`, a `questcounter` alias and Bash, Zsh and Fish completion scripts.

To opt in to publishing stable formulas, the maintainer sets the repository variable `PUBLISH_HOMEBREW` to `true` and stores a `HOMEBREW_TAP_TOKEN` Actions secret with contents write access limited to the owner's `homebrew-tap` repository. The job compares the formula with the published download and updates only `Formula/questcounter.rb` on the tap's main branch for the latest stable release. A prerelease or preview skips this job.

After the first tap update, install with `brew install Question406/tap/questcounter`. Check the result with `board version` and use `brew upgrade questcounter` for later updates.

## Docker Compose from source

For a new board, set a private `TRACKER_TOKEN` of at least 24 characters in your environment and run the commands below from the repository root. Keep the same token across restarts.

```sh
docker compose up -d --build
docker compose exec board board doctor
```

The [Compose file](../compose.yaml) maps the board to `127.0.0.1:18728`. Set `QUESTCOUNTER_PORT` to change the host port. A named volume retains the board under `/data/board` and optional backups under `/data/backups`. Use `docker compose down` to stop without deleting the volume. Avoid starting another scheduler for an existing board.

## Prebuilt container images

The image job publishes Linux amd64 and arm64 to `ghcr.io/question406/questcounter:<tag>`. The latest stable release also updates `latest`. After the first push, check package visibility in GitHub Packages before expecting anonymous pulls. A private package requires registry access.

With `TRACKER_TOKEN` set and `TAG` set to a published image tag, start a new instance with persistent storage.

```sh
docker run -d --name questcounter --read-only --tmpfs /tmp --cap-drop ALL \
  -e TRACKER_TOKEN -p 127.0.0.1:18728:18728 \
  -v questcounter-data:/data "ghcr.io/question406/questcounter:$TAG"
docker exec questcounter board doctor
```

The image runs as UID 65532. A bind mount must be writable by that user. Both packaging routes reuse the CLI and service in the same executable. The release job uses the checked Linux downloads directly.
