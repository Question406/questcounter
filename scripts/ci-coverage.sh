#!/usr/bin/env bash
# Measure both revisions on one runner, without changing the checked-out source.
set -euo pipefail

base=${BASE_SHA:-}
if [[ $base == 0000000000000000000000000000000000000000 ]]; then
  # The first push to a branch has no previous tip.
  base=$(git merge-base HEAD "refs/remotes/origin/$DEFAULT_BRANCH" || true)
elif [[ -z $base ]]; then
  base=$(git rev-parse --verify --quiet HEAD^ || true)
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
profile=
if [[ $base =~ ^[0-9a-f]{40}$ ]] && git cat-file -e "$base^{commit}" 2>/dev/null; then
  mkdir "$tmp/base"
  git archive "$base" | tar -x -C "$tmp/base"
  if (cd "$tmp/base" && go test -coverprofile="$tmp/base.out" ./internal/...); then
    profile="$tmp/base.out"
  else
    echo "::warning::Base tests failed at $base. Reporting current coverage only."
  fi
else
  echo "::notice::No previous revision available. Reporting current coverage only."
fi
make coverage COVERAGE_BASE="$profile"
if [[ -n $profile ]]; then
  printf '\nBase commit `%s`\n' "$base" >> bin/coverage.md
fi
cat bin/coverage.md >> "$GITHUB_STEP_SUMMARY"
