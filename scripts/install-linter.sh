#!/usr/bin/env bash
# Keep development tools outside the application module and release binaries.
set -euo pipefail
version=2.16.0
target="$1"
destination="$2"

# Digests of the upstream release archives for this version.
case "$target" in
  darwin-amd64) digest=7710ab59de86192b35ec8426689c2f872a76ee4bd9bb32d1b5250a46bcdbe073 ;;
  darwin-arm64) digest=8f3104e0d219eab74e020263cc3b7a19f5b8868bbf4778ccce2eaaa86bfe5bcf ;;
  linux-amd64)  digest=9bb2f6f4a1d527a30f4dbf185efcb6435e86578f3bef62eb0a476467ca15e758 ;;
  linux-arm64)  digest=528fd13315d32c624407cbd1f8e0193cbb469c3911ff5c998fbc5a40091e1066 ;;
  *) echo "Unsupported platform $target. Set LINTER to a local golangci-lint executable." >&2; exit 1 ;;
esac

name="golangci-lint-$version-$target"
mkdir -p "$(dirname "$destination")"
tmp=$(mktemp -d "$destination.tmp.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --proto '=https' --retry 3 --max-time 180 \
  "https://github.com/golangci/golangci-lint/releases/download/v$version/$name.tar.gz" -o "$tmp/archive"
if command -v sha256sum >/dev/null; then
  echo "$digest  $tmp/archive" | sha256sum -c -
else
  echo "$digest  $tmp/archive" | shasum -a 256 -c -
fi
tar -xzOf "$tmp/archive" "$name/golangci-lint" > "$tmp/binary"
chmod 755 "$tmp/binary"
mv "$tmp/binary" "$destination"
