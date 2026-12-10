#!/bin/bash
# The commit gate: typecheck, lint, wording, test lint, tool self-tests, logic suites, bundle size. Used by the git hook, `npm run verify` and scripts/commit.sh.
set -e
cd "$(dirname "$0")/.."
node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit
node node_modules/typescript/bin/tsc -p local/tsconfig.json --noEmit
node node_modules/typescript/bin/tsc -p local/tsconfig.vite.json --noEmit
node node_modules/eslint/bin/eslint.js . --quiet --ignore-pattern '.claude/**' --ignore-pattern 'local/dist/**'
node tests/wording/check.mjs
node tests/wording/check.test.mjs
node tests/lint/check.mjs
node tests/lint/local-route.mjs
node tests/lint/local-route.test.mjs
node tests/tools/local-acl.test.mjs
node tests/lint/names.mjs
node tests/lint/installer.mjs
node tests/installer/mac-selftest.mjs
node tests/tools/default-out.test.mjs
node tests/gen/bundle.test.mjs
node tests/tools/bundle-size.test.mjs
node tests/tools/release-notes.test.mjs
node tests/tools/review-pr.test.mjs
node tests/tools/check-npm-feed.test.mjs
node tests/tools/ms-contract.test.mjs
node tests/tools/exec.test.mjs
node tests/tools/dialogs.test.mjs
node tests/e2e/boss-says.test.mjs
node tests/e2e/changed-selection.test.mjs
node tests/e2e/connector-counts.test.mjs
node tests/e2e/term-selection.test.mjs
bash tests/gen/run.sh
node tests/tools/bundle-size.mjs
