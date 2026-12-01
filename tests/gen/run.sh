#!/bin/bash
# Logic suites. Usage: tests/gen/run.sh [suite ...]   (no args = every *.ts here)
# One esbuild pass bundles every suite (shared chunks, alias, tsconfig, clock inject), swaps generated
# connector services for stub/, then runs each suite in its own node process so one failure hides nothing.
# Every suite runs on a company file (stub/company.ts, injected): Microsoft's, docs/specs/companies/microsoft.company.json.
# A suite with the line "// Runs under every company file." also runs as "<suite>@test-company": a second
# pass bundles it with tests/fixtures/company/test-company.company.json as the company file in effect.
# Naming a suite runs both; "<suite>@test-company" runs only that one.
# GEN_JOBS=n runs up to n suites at once (default 1; capped at the CPU count).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"
ESB="$APP/node_modules/@esbuild/linux-x64/bin/esbuild"; [ -x "$ESB" ] || ESB="$APP/node_modules/.bin/esbuild"
# Output lives outside the app folder: writes inside it reload the dev server.
OUT="${GEN_OUT:-/tmp/mordecai-gen}"; mkdir -p "$OUT/test-company"; cp "$HERE/stub/generated.mjs" "$OUT/"; cp "$HERE/stub/generated.mjs" "$OUT/test-company/"
cd "$HERE"; ASKED="$*"; [ -n "$ASKED" ] || ASKED=$(ls *.ts | sed 's/\.ts$//')
everyCompany() { grep -qx "// Runs under every company file." "$1.ts"; }
SUITES=""; BASE=(); VARIANT=()
for s in $ASKED; do
  case "$s" in
    *@test-company) SUITES="$SUITES $s"; VARIANT+=("${s%@test-company}.ts") ;;
    *) SUITES="$SUITES $s"; BASE+=("$s.ts"); if everyCompany "$s"; then SUITES="$SUITES $s@test-company"; VARIANT+=("$s.ts"); fi ;;
  esac
done
CPUS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1); JOBS="${GEN_JOBS:-1}"
[ "$JOBS" -gt "$CPUS" ] && JOBS="$CPUS"; [ "$JOBS" -ge 1 ] || JOBS=1
rm -f "$OUT"/chunk-*.mjs # left by older splitting builds
build() { # build <outdir> <company> <entry...>
  local dir="$1" company="$2"; shift 2; local file="$APP/docs/specs/companies/microsoft.company.json"
  [ "$company" = test-company ] && file="$APP/tests/fixtures/company/test-company.company.json"
  "$ESB" "$@" --bundle --platform=node --format=esm --outdir="$dir" --out-extension:.js=.mjs --log-level=error \
    --tsconfig="$APP/tsconfig.app.json" "--alias:company-file-in-effect=$file" --alias:@="$APP/src" --alias:xlsx=xlsx/xlsx.mjs \
    --inject:"$HERE/stub/clock.mjs" --inject:"$HERE/stub/company.ts" \
    "--define:process.env.GEN_COMPANY=\"$company\"" "--external:../../generated"
  sed -i 's#from "\.\./\.\./generated"#from "./generated.mjs"#g' $(ls "$dir"/*.mjs | grep -v '/generated\.mjs$')
}
[ ${#BASE[@]} -gt 0 ] && build "$OUT" microsoft "${BASE[@]}"
[ ${#VARIANT[@]} -gt 0 ] && build "$OUT/test-company" test-company "${VARIANT[@]}"
run_one() { # writes "$OUT/$1.status" (0 = pass); never fails the caller
  local js="$OUT/$1.mjs"; case "$1" in *@test-company) js="$OUT/test-company/${1%@test-company}.mjs" ;; esac
  if node "$js" > "$OUT/$1.log" 2>&1; then echo 0 > "$OUT/$1.status"; else echo 1 > "$OUT/$1.status"; fi
}
export -f run_one; export OUT
if [ "$JOBS" -gt 1 ]; then echo $SUITES | tr ' ' '\n' | xargs -P "$JOBS" -I{} bash -c 'run_one {}'
else for s in $SUITES; do run_one "$s"; done; fi
fail=0
for s in $SUITES; do
  if [ "$(cat "$OUT/$s.status")" = 0 ]; then echo "ok   $s"; else echo "FAIL $s (see $OUT/$s.log)"; tail -5 "$OUT/$s.log"; fail=1; fi
done
exit $fail
