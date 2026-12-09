#!/bin/bash
# Mac: the weekly check for a new Mordecai. The installer copies this into its setup folder and asks
# macOS to run it each Monday. When the newest Mordecai release on GitHub is newer than the version this
# computer published, it asks whether to update; it never updates without that click. Before the first
# release exists, it reads the version on the branch the installer recorded (main), the same way the
# Update Mordecai icon chooses what to download (get-mordecai.sh).
# It reads only its own setup folder, so macOS never asks it for access to Documents or Desktop.
set -u

TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"
setting() { head -1 "$TOOLS/$1" 2>/dev/null; }
REPO="$(setting repo)"; REPO="${REPO:-parthalon025/mordecai}"
BRANCH="${MORDECAI_BRANCH:-$(setting branch)}"; BRANCH="${BRANCH:-main}"
INSTALLED="$(setting installed-version)"
UPDATER="$TOOLS/Update Mordecai.command"
[ -f "$UPDATER" ] || exit 0

# The newest release's tag, such as v1.8.0, or nothing. The same as in get-mordecai.sh.
latest_release() {
  local url
  url="$(curl -fsSLI -m 30 -o /dev/null -w '%{url_effective}' "https://github.com/$1/releases/latest" 2>/dev/null)" || return 0
  printf '%s\n' "${url##*/releases/tag/}" | grep -Ex 'v[0-9]+\.[0-9]+\.[0-9]+' || true
}

# True when version $1 is newer than $2. An unreadable $2 counts as older.
newer() {
  [[ "$2" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || return 0
  local IFS=. a b i
  read -r -a a <<< "$1"; read -r -a b <<< "$2"
  for i in 0 1 2; do
    [ "${a[i]}" -gt "${b[i]}" ] && return 0
    [ "${a[i]}" -lt "${b[i]}" ] && return 1
  done
  return 1
}

version_of() { grep -Eo 'version: "[0-9]+\.[0-9]+\.[0-9]+"' | head -1 | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+'; }
TAG=""
[ -n "${MORDECAI_BRANCH:-}" ] || TAG="$(latest_release "$REPO")"
if [ -n "$TAG" ]; then
  LATEST="${TAG#v}"
else
  LATEST="$(curl -fsSL -m 30 "https://raw.githubusercontent.com/$REPO/$BRANCH/src/lib/versions.ts" 2>/dev/null | version_of)"
fi
[ -n "$LATEST" ] || exit 0                # offline, or GitHub didn't answer: try again next week
newer "$LATEST" "$INSTALLED" || exit 0    # already up to date: never offer an older version

if [[ "$INSTALLED" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then HAVE=" You have $INSTALLED."; else HAVE=""; fi
if osascript -e 'on run argv' \
  -e 'display dialog (item 1 of argv) with title "Mordecai" buttons {"Later", "Update now"} default button 2 cancel button 1' \
  -e 'end run' "Mordecai $LATEST is available.$HAVE

Update now downloads it and publishes it for everyone in your organization who uses Mordecai. It takes a few minutes, in a Terminal window.

Later asks again next week." >/dev/null 2>&1; then
  open "$UPDATER"
fi
exit 0
