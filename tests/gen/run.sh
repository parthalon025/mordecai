#!/bin/bash
# Logic suites. Usage: tests/gen/run.sh [suite ...]   (no args = every *.ts here)
# One esbuild pass bundles every suite (shared chunks, alias, tsconfig, clock inject), swaps generated
# connector services for stub/, then runs each suite in its own node process so one failure hides nothing.
# GEN_JOBS=n runs up to n suites at once (default 1; capped at the CPU count).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"
ESB="$APP/node_modules/@esbuild/linux-x64/bin/esbuild"; [ -x "$ESB" ] || ESB="$APP/node_modules/.bin/esbuild"
# Output lives outside the app folder: writes inside it reload the dev server.
OUT="${GEN_OUT:-/tmp/mordecai-gen}"; mkdir -p "$OUT"; cp "$HERE/stub/generated.mjs" "$OUT/"
cd "$HERE"; SUITES="$*"; [ -n "$SUITES" ] || SUITES=$(ls *.ts | sed 's/\.ts$//')
CPUS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1); JOBS="${GEN_JOBS:-1}"
[ "$JOBS" -gt "$CPUS" ] && JOBS="$CPUS"; [ "$JOBS" -ge 1 ] || JOBS=1
ENTRIES=(); for s in $SUITES; do ENTRIES+=("$s.ts"); done
rm -f "$OUT"/chunk-*.mjs # left by older splitting builds
"$ESB" "${ENTRIES[@]}" --bundle --platform=node --format=esm --outdir="$OUT" --out-extension:.js=.mjs --log-level=error \
  --tsconfig="$APP/tsconfig.app.json" --alias:@="$APP/src" --alias:xlsx=xlsx/xlsx.mjs --inject:"$HERE/stub/clock.mjs" "--external:../../generated"
sed -i 's#from "\.\./\.\./generated"#from "./generated.mjs"#g' $(ls "$OUT"/*.mjs | grep -v '/generated\.mjs$')
run_one() { # writes "$OUT/$1.status" (0 = pass); never fails the caller
  if node "$OUT/$1.mjs" > "$OUT/$1.log" 2>&1; then echo 0 > "$OUT/$1.status"; else echo 1 > "$OUT/$1.status"; fi
}
export -f run_one; export OUT
if [ "$JOBS" -gt 1 ]; then echo $SUITES | tr ' ' '\n' | xargs -P "$JOBS" -I{} bash -c 'run_one {}'
else for s in $SUITES; do run_one "$s"; done; fi
fail=0
for s in $SUITES; do
  if [ "$(cat "$OUT/$s.status")" = 0 ]; then echo "ok   $s"; else echo "FAIL $s (see $OUT/$s.log)"; tail -5 "$OUT/$s.log"; fail=1; fi
done
exit $fail
