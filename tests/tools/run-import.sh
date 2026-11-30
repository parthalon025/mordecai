#!/bin/bash
# Bundles tests/tools/import-report.ts with the app's esbuild and runs it on $REPORTS. Output stays outside the app.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"
OUT="${GEN_OUT:-/mnt/workspace/gen-out}"; mkdir -p "$OUT"
"$APP/node_modules/@esbuild/linux-x64/bin/esbuild" "$HERE/import-report.ts" --bundle --platform=node --format=esm \
  --outfile="$OUT/import-report.mjs" --log-level=error --tsconfig="$APP/tsconfig.app.json" --alias:@="$APP/src" \
  --banner:js="import{createRequire as __cr}from'module';const require=__cr(import.meta.url);"
node "$OUT/import-report.mjs"
