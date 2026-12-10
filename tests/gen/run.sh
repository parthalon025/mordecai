#!/bin/bash
# Logic suites. Usage: tests/gen/run.sh [suite ...]   (no args = every *.ts here)
# One esbuild pass bundles every suite (shared chunks, alias, tsconfig, clock inject), swaps generated
# connector services for stub/, then runs each suite in its own node process so one failure hides nothing.
# Every suite runs on a company file (stub/company.ts, injected): Microsoft's, docs/specs/companies/microsoft.company.json.
# A suite with the line "// Runs under every company file." also runs as "<suite>@test-company": a second
# pass bundles it with tests/fixtures/company/test-company.company.json as the company file in effect.
# Every suite starts on the registry's start Skin (src/lib/skins/index.ts), as the app does; one with the line
# "// Runs under every Skin." also runs as "<suite>@plain": a third pass bundles it on Microsoft's file with
# the plain Skin in use (stub/skin.ts).
# Naming a suite runs every variant; "<suite>@test-company" or "<suite>@plain" runs only that one.
# GEN_JOBS=n runs up to n suites at once (default 1; capped at the CPU count).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"
ESB="$APP/node_modules/@esbuild/linux-x64/bin/esbuild"; [ -x "$ESB" ] || ESB="$APP/node_modules/.bin/esbuild"
# Output lives outside the app folder: writes inside it reload the dev server.
# Default is per checkout (tests/tools/default-out.mjs), so concurrent runs from two worktrees never share it; GEN_OUT wins.
OUT="${GEN_OUT:-$(node "$APP/tests/tools/default-out.mjs" gen)}"; export GEN_OUT="$OUT"; mkdir -p "$OUT/test-company" "$OUT/plain"; for d in "$OUT" "$OUT/test-company" "$OUT/plain"; do cp "$HERE/stub/generated.mjs" "$d/"; done
cd "$HERE"; ASKED="$*"; [ -n "$ASKED" ] || ASKED=$(ls *.ts | sed 's/\.ts$//')
everyCompany() { grep -qx "// Runs under every company file." "$1.ts"; }
everySkin() { grep -qx "// Runs under every Skin." "$1.ts"; }
SUITES=""; BASE=(); VARIANT=(); PLAIN=()
for s in $ASKED; do
  case "$s" in
    *@test-company) SUITES="$SUITES $s"; VARIANT+=("${s%@test-company}.ts") ;;
    *@plain) SUITES="$SUITES $s"; PLAIN+=("${s%@plain}.ts") ;;
    *) SUITES="$SUITES $s"; BASE+=("$s.ts")
       if everyCompany "$s"; then SUITES="$SUITES $s@test-company"; VARIANT+=("$s.ts"); fi
       if everySkin "$s"; then SUITES="$SUITES $s@plain"; PLAIN+=("$s.ts"); fi ;;
  esac
done
CPUS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1); JOBS="${GEN_JOBS:-1}"
[ "$JOBS" -gt "$CPUS" ] && JOBS="$CPUS"; [ "$JOBS" -ge 1 ] || JOBS=1
rm -f "$OUT"/chunk-*.mjs # left by older splitting builds
build() { # build <outdir> <company> <skin> <entry...>
  local dir="$1" company="$2" skin="$3"; shift 3; local file="$APP/docs/specs/companies/microsoft.company.json"
  [ "$company" = test-company ] && file="$APP/tests/fixtures/company/test-company.company.json"
  "$ESB" "$@" --bundle --platform=node --format=esm --outdir="$dir" --out-extension:.js=.mjs --log-level=error \
    --tsconfig="$APP/tsconfig.app.json" "--alias:company-file-in-effect=$file" --alias:@="$APP/src" --alias:xlsx=xlsx/xlsx.mjs \
    --inject:"$HERE/stub/clock.mjs" --inject:"$HERE/stub/company.ts" --inject:"$HERE/stub/skin.ts" --inject:"$HERE/stub/glob.mjs" --define:import.meta.glob=viteGlobStub \
    "--define:process.env.GEN_COMPANY=\"$company\"" "--define:process.env.GEN_SKIN=\"$skin\"" "--external:../../generated"
  sed -i 's#from "\.\./\.\./generated"#from "./generated.mjs"#g' $(ls "$dir"/*.mjs | grep -v '/generated\.mjs$')
}
[ ${#BASE[@]} -gt 0 ] && build "$OUT" microsoft start "${BASE[@]}"
[ ${#VARIANT[@]} -gt 0 ] && build "$OUT/test-company" test-company start "${VARIANT[@]}"
[ ${#PLAIN[@]} -gt 0 ] && build "$OUT/plain" microsoft plain "${PLAIN[@]}"
run_one() { # writes "$OUT/$1.status" (0 = pass); never fails the caller
  local js="$OUT/$1.mjs"
  case "$1" in *@test-company) js="$OUT/test-company/${1%@test-company}.mjs" ;; *@plain) js="$OUT/plain/${1%@plain}.mjs" ;; esac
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
