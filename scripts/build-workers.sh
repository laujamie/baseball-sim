#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${ERAS_DATA:-}" != fake && ! -f data/retrosheet/calendar.json ]]; then
  pnpm run data:fetch
fi

pnpm run build
cp apps/web/_headers dist/_headers
