#!/usr/bin/env bash
# Share one generated league across isolated Node test processes. Only CI
# supplies a persistent path, restored with an exact input hash.
set -euo pipefail
if [[ -z "${ERAS_TEST_DATA:-}" ]]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  export ERAS_TEST_DATA="$tmp/leagues.json"
fi

if [[ ! -f "$ERAS_TEST_DATA" ]]; then
  ERAS_DATA=fake node "$(dirname "$0")/../packages/data/tests/generate.ts"
fi
"$@"
