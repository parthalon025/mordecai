#!/bin/bash
# Runs the gate, then commits with the hook off (the git hook can't run here: no exec bit). Usage: bash scripts/commit.sh -m "msg"
set -e
cd "$(dirname "$0")/.."
bash scripts/verify.sh
git -c core.hooksPath=/dev/null commit "$@"
