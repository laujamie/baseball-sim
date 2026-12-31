#!/usr/bin/env bash
# Download the generated game data from this project's GitHub release, so
# hosted builds never contact Retrosheet. For new data, publish a new release
# and update both values below.
set -euo pipefail

tag="data-2026-12-31.1"
sha256="5aae33b4214c344125b7c576a917d618011ef3ef62cd7799715edca5571734c7"
url="https://github.com/laujamie/baseball-sim/releases/download/$tag/retro-data.tar.gz"

cd "$(dirname "$0")/.."
if [[ -e data/retrosheet/calendar.json && "${1:-}" != "--force" ]]; then
  echo "data/retrosheet already has game data. Pass --force to replace it with $tag." >&2
  exit 1
fi

archive="$(mktemp)"
trap 'rm -f "$archive"' EXIT
echo "Downloading $url"
curl -fsSL --connect-timeout 15 --retry 3 "$url" -o "$archive"

if command -v sha256sum >/dev/null; then
  actual="$(sha256sum <"$archive")"
else
  actual="$(shasum -a 256 <"$archive")"
fi
actual="${actual%% *}"
if [[ "$actual" != "$sha256" ]]; then
  echo "Checksum mismatch for $tag. Expected $sha256, got $actual." >&2
  exit 1
fi

tar -xzf "$archive"
echo "Unpacked $tag into data/retrosheet"
