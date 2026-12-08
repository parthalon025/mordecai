#!/bin/bash
# Mac: the weekly check for a new Mordecai. The installer copies this into its setup folder and asks
# macOS to run it each Monday. When the newest Mordecai on GitHub has a different version number from
# the one this computer published, it asks whether to update; it never updates without that click.
# It reads only its own setup folder, so macOS never asks it for access to Documents or Desktop.
set -u

TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"
setting() { head -1 "$TOOLS/$1" 2>/dev/null; }
REPO="$(setting repo)"; REPO="${REPO:-parthalon025/mordecai}"
BRANCH="$(setting branch)"; BRANCH="${BRANCH:-main}"
INSTALLED="$(setting installed-version)"
UPDATER="$TOOLS/Update Mordecai.command"
[ -f "$UPDATER" ] || exit 0

version_of() { grep -Eo 'version: "[0-9]+\.[0-9]+\.[0-9]+"' | head -1 | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+'; }
LATEST="$(curl -fsSL -m 30 "https://raw.githubusercontent.com/$REPO/$BRANCH/src/lib/versions.ts" 2>/dev/null | version_of)"
[ -n "$LATEST" ] || exit 0              # offline, or GitHub didn't answer: try again next week
[ "$LATEST" = "$INSTALLED" ] && exit 0  # already up to date

if [ -n "$INSTALLED" ]; then HAVE=" You have $INSTALLED."; else HAVE=""; fi
if osascript -e 'on run argv' \
  -e 'display dialog (item 1 of argv) with title "Mordecai" buttons {"Later", "Update now"} default button 2 cancel button 1' \
  -e 'end run' "Mordecai $LATEST is available.$HAVE

Update now downloads it and publishes it for everyone in your organization who uses Mordecai. It takes a few minutes, in a Terminal window.

Later asks again next week." >/dev/null 2>&1; then
  open "$UPDATER"
fi
exit 0
