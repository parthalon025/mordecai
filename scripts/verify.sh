#!/bin/bash
# The commit gate: typecheck, lint, wording, test lint, logic suites. Used by the git hook, `npm run verify` and scripts/commit.sh.
set -e
cd "$(dirname "$0")/.."
node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit
node node_modules/eslint/bin/eslint.js . --quiet --ignore-pattern '.claude/**'
node tests/wording/check.mjs
node tests/wording/check.test.mjs
node tests/lint/check.mjs
node tests/tools/default-out.test.mjs
bash tests/gen/run.sh
