#!/bin/bash
# Logic suites. Usage: tests/gen/run.sh [suite ...]   (no args = every *.ts here)
# One esbuild pass bundles every suite (tests/gen/bundle.mjs: alias, tsconfig, clock inject, generated connector
# services swapped for stub/), then runs each suite in its own node process so one failure hides nothing.
# esbuild is found through this checkout's package file (tests/tools/esbuild.mjs), on any platform and install layout.
# Every suite runs on a company file (stub/company.ts, injected): Microsoft's, docs/specs/companies/microsoft.company.json.
# A suite with the line "// Runs under every company file." also runs as "<suite>@test-company": a second
# pass bundles it with tests/fixtures/company/test-company.company.json as the company file in effect.
# Every suite starts on the registry's start Skin (src/lib/skins/index.ts), as the app does; one with the line
# "// Runs under every Skin." also runs as "<suite>@plain": a third pass bundles it on Microsoft's file with
# the plain Skin in use (stub/skin.ts).
# A suite with the line "// Runs on the local route." runs only in a fourth pass, into $OUT/local (bundle.mjs --local): the
# generated client is bundled for real, its SDK's data and telemetry modules aliased to the On this computer SDK stand-in
# (src/lib/local-route/), so app modules reach a program the suite starts in process, over the fake Graph (tests/local/fake-graph.ts).
# Naming a suite runs every variant; "<suite>@test-company" or "<suite>@plain" runs only that one.
# GEN_JOBS=n runs up to n suites at once (default 1; capped at the CPU count).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"
# Output lives outside the app folder: writes inside it reload the dev server.
# Default is per checkout (tests/tools/default-out.mjs), so concurrent runs from two worktrees never share it; GEN_OUT wins.
OUT="${GEN_OUT:-$(node "$APP/tests/tools/default-out.mjs" gen)}"; export GEN_OUT="$OUT"; mkdir -p "$OUT"
cd "$HERE"; ASKED="$*"; [ -n "$ASKED" ] || ASKED=$(ls *.ts | sed 's/\.ts$//')
everyCompany() { grep -qx "// Runs under every company file." "$1.ts"; }
everySkin() { grep -qx "// Runs under every Skin." "$1.ts"; }
localRoute() { grep -qx "// Runs on the local route." "$1.ts"; }
SUITES=""; BASE=(); VARIANT=(); PLAIN=(); LOCAL=(); LOCALS=" "
for s in $ASKED; do
  case "$s" in
    *@test-company) SUITES="$SUITES $s"; VARIANT+=("${s%@test-company}.ts") ;;
    *@plain) SUITES="$SUITES $s"; PLAIN+=("${s%@plain}.ts") ;;
    *) SUITES="$SUITES $s"
       if localRoute "$s"; then LOCAL+=("$s.ts"); LOCALS="$LOCALS$s "; continue; fi
       BASE+=("$s.ts")
       if everyCompany "$s"; then SUITES="$SUITES $s@test-company"; VARIANT+=("$s.ts"); fi
       if everySkin "$s"; then SUITES="$SUITES $s@plain"; PLAIN+=("$s.ts"); fi ;;
  esac
done
CPUS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1); JOBS="${GEN_JOBS:-1}"
[ "$JOBS" -gt "$CPUS" ] && JOBS="$CPUS"; [ "$JOBS" -ge 1 ] || JOBS=1
rm -f "$OUT"/chunk-*.mjs # left by older splitting builds
build() { node "$HERE/bundle.mjs" "$@"; } # build [--local] <outdir> <microsoft|test-company> <start|plain> <entry...>; exits 1 when esbuild is missing
[ ${#BASE[@]} -gt 0 ] && build "$OUT" microsoft start "${BASE[@]}"
[ ${#VARIANT[@]} -gt 0 ] && build "$OUT/test-company" test-company start "${VARIANT[@]}"
[ ${#PLAIN[@]} -gt 0 ] && build "$OUT/plain" microsoft plain "${PLAIN[@]}"
[ ${#LOCAL[@]} -gt 0 ] && build --local "$OUT/local" microsoft start "${LOCAL[@]}"
run_one() { # writes "$OUT/$1.status" (0 = pass); never fails the caller
  local js="$OUT/$1.mjs"
  case "$1" in *@test-company) js="$OUT/test-company/${1%@test-company}.mjs" ;; *@plain) js="$OUT/plain/${1%@plain}.mjs" ;; esac
  case "$LOCALS" in *" $1 "*) js="$OUT/local/$1.mjs" ;; esac
  if node "$js" > "$OUT/$1.log" 2>&1; then echo 0 > "$OUT/$1.status"; else echo 1 > "$OUT/$1.status"; fi
}
export -f run_one; export OUT LOCALS
if [ "$JOBS" -gt 1 ]; then echo $SUITES | tr ' ' '\n' | xargs -P "$JOBS" -I{} bash -c 'run_one {}'
else for s in $SUITES; do run_one "$s"; done; fi
fail=0
for s in $SUITES; do
  if [ "$(cat "$OUT/$s.status")" = 0 ]; then echo "ok   $s"; else echo "FAIL $s (see $OUT/$s.log)"; tail -5 "$OUT/$s.log"; fail=1; fi
done
exit $fail
