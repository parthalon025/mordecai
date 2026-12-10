#!/bin/bash
# Bundles tests/tools/import-report.ts with the app's esbuild (tests/tools/bundle-import.mjs) and runs it on $REPORTS.
# Output stays outside the app: GEN_OUT, default this checkout's gen folder (tests/tools/default-out.mjs).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${GEN_OUT:-$(node "$HERE/default-out.mjs" gen)}"; mkdir -p "$OUT"
node "$HERE/bundle-import.mjs" "$OUT/import-report.mjs"
node "$OUT/import-report.mjs"
