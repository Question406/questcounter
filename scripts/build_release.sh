#!/usr/bin/env bash
# Build after the UI. Production and preview jobs share the same inputs.
set -euo pipefail
: "${TAG:?set a version tag}"
python3 -B -c 'import sys; sys.path.insert(0, "scripts"); from release_notes import TAG; sys.exit(0 if TAG.fullmatch(sys.argv[1]) else "invalid tag")' "$TAG"
mkdir -p release
module=github.com/Question406/questcounter/internal
revision=$(git rev-parse HEAD)
source_time=$(git show -s --format=%cI HEAD)
version_flag="-X=$module/tracker.Release=${TAG#v}"
flags="-s -w $version_flag -X=$module/cli.Revision=$revision -X=$module/cli.SourceTime=$source_time"
for target in darwin-amd64 darwin-arm64 linux-amd64 linux-arm64; do
  file="release/board-$target"
  GOOS="${target%-*}" GOARCH="${target#*-}" CGO_ENABLED=0 \
    go build -buildvcs=false -trimpath -ldflags="$flags" -o "$file" ./cmd/board
  go version -m "$file" | grep -F "GOOS=${target%-*}"
  go version -m "$file" | grep -F "GOARCH=${target#*-}"
  grep -aFq "${TAG#v}" "$file"
  grep -aFq "$revision" "$file"
done
native="release/board-$(go env GOHOSTOS)-$(go env GOHOSTARCH)"
"$native" version | jq -e --arg version "${TAG#v}" --arg sha "$revision" \
  '.version == $version and .commit == $sha and .sourceTime != "unknown"'
"$native" openapi > release/openapi.json
python3 -B scripts/homebrew.py > release/questcounter.rb
ruby -c release/questcounter.rb
