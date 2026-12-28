#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
export START_UNPAPER_SHORT="${START_UNPAPER_SHORT:-2026-11-23}"
LEGACY_REFERENCE="$(bash scripts/prepare-legacy.sh)"
export LEGACY_REFERENCE
exec ./node_modules/.bin/tsx scripts/golden.ts "$@"
