"""Write Markdown for a tagged build, including changes pushed without a PR."""

import os
import re
import subprocess
import sys
from html import escape

NUMBER = r"(?:0|[1-9][0-9]*)"
STABLE = rf"v{NUMBER}\.{NUMBER}\.{NUMBER}"
IDENTIFIER = rf"(?:{NUMBER}|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)"
TAG = re.compile(rf"{STABLE}(?:-{IDENTIFIER}(?:\.{IDENTIFIER})*)?")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).splitlines()


def previous_release(tag, published):
    # Ignore drafts, prereleases, tags on unrelated branches and unpublished tags.
    for ref in git("tag", "--merged", "HEAD", "--sort=-version:refname"):
        if ref != tag and ref in published and re.fullmatch(STABLE, ref):
            return ref
    return None


def changes(url, tag, previous):
    revision = f"refs/tags/{previous}..HEAD" if previous else "HEAD"
    commits = git("log", "--first-parent", "-n", "20", "--format=%H %s", revision)
    yield f"## Changes since {previous}" if previous else "## Recent changes"
    yield ""
    for line in commits:
        sha, _, subject = line.partition(" ")
        # Treat commit titles as text, even if they contain Markdown or HTML.
        title = re.sub(r"([\\*`_\[\]~])", r"\\\1", escape(subject, quote=False))
        yield f"- {title} ([{sha[:7]}]({url}/commit/{sha}))"
    if not commits:
        yield "No new commits in this range."
    if previous:
        yield ""
        yield f"[Full comparison]({url}/compare/{previous}...{tag})"


def notes(repo, tag, published):
    if not TAG.fullmatch(tag):
        raise ValueError("Expected vMAJOR.MINOR.PATCH with an optional prerelease suffix")
    url = f"https://github.com/{repo}"
    download = f"{url}/releases/download/{tag}"
    readme = f"{url}/blob/{tag}/README.md"
    history = "\n".join(changes(url, tag, previous_release(tag, published)))
    commit = git("rev-parse", "HEAD")[0]
    return f"""<!-- questcounter-build {commit} -->
{history}

## Downloads

Each executable includes the CLI, server, web interface and SQLite.

| Platform | amd64 | arm64 |
| --- | --- | --- |
| macOS | [Intel Mac]({download}/board-darwin-amd64) | [Apple silicon Mac]({download}/board-darwin-arm64) |
| Linux | [x86-64]({download}/board-linux-amd64) | [AArch64]({download}/board-linux-arm64) |

[OpenAPI reference]({download}/openapi.json) · [SPDX inventory]({download}/questcounter.spdx.json) · [Homebrew formula]({download}/questcounter.rb)

Compare the file's SHA-256 hash with [SHA256SUMS]({download}/SHA256SUMS).
Use `shasum -a 256 <file>` on macOS or `sha256sum <file>` on Linux.
To check provenance, run `gh attestation verify <file> --repo {repo}`.
The macOS binaries have no Apple Developer ID signature or notarization.

## Installation and upgrades

For a [new board]({readme}#starting-a-local-board), rename the download to `board`,
run `chmod +x ./board`, then run `./board start` and `./board status`.

For an upgrade, [back up the database]({readme}#sqlite-backup-and-recovery)
on the server host. Stop the service, replace the executable and restart with the same
address and data directory. Verify version `{tag[1:]}` with `./board status`."""


if __name__ == "__main__":
    published = set(sys.stdin.read().splitlines())
    print(notes(os.environ["GITHUB_REPOSITORY"], os.environ["TAG"], published))
