#!/bin/bash
# Mac: downloads the newest Mordecai release and starts its installer. Paste this line into Terminal:
#   for u in https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) /bin/bash -c "$s";; *) echo "Setup stopped: couldn't download Mordecai's setup program. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address). Or download Mordecai.zip in your browser from https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip and do what INSTALL.md says for this message (under If something goes wrong)."; (exit 1);; esac
# (bash -c, not a pipe into bash, so the installer can still ask its questions in Terminal.)
# First run: puts Mordecai in a Mordecai folder in your home folder. Later runs: update that folder,
# keeping what makes the app yours (ms.config.json, gestalt.config.json, generated, the Git history), then publish.
# Which Mordecai: the newest release, tagged v<version> (such as v1.8.0). Before the first release
# exists, or when GitHub doesn't answer, the branch the installer recorded (main). MORDECAI_BRANCH set
# by hand (for testing) always downloads that branch. MORDECAI_ARCHIVE set by the installer harness (tests/installer)
# names a Mordecai zip on this computer to use instead of any lookup or download; a Manager never sets it.
set -euo pipefail

# How setup started, for the words of its stops (spec #305, MORDECAI_ENTRY, frozen in docs/adr/0016): the Update Mordecai icon exports
# MORDECAI_DIR, MORDECAI_SETUP_DIR and MORDECAI_REPO together, so all three set means update-icon; anything else is the pasted Terminal line.
# A marker the caller already set (even empty) is kept.
# entry-begin
[ -n "${MORDECAI_ENTRY+x}" ] || if [ -n "${MORDECAI_DIR:-}" ] && [ -n "${MORDECAI_SETUP_DIR:-}" ] && [ -n "${MORDECAI_REPO:-}" ]; then
  MORDECAI_ENTRY=update-icon
else
  MORDECAI_ENTRY=terminal-line
fi
# entry-end

# The installer records where it put the app and where updates come from, so every way of
# updating finds the same copy instead of making a second app.
TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"
setting() { head -1 "$TOOLS/$1" 2>/dev/null || true; }
REPO="${MORDECAI_REPO:-$(setting repo)}"; REPO="${REPO:-parthalon025/mordecai}"
BRANCH="${MORDECAI_BRANCH:-$(setting branch)}"; BRANCH="${BRANCH:-main}"
DEST="${MORDECAI_DIR:-$(setting app-dir)}"
# The folder to update is gone (moved, renamed or deleted), setup recorded one, and there is no Mordecai folder in the default place:
# stop before downloading anything, instead of making a second app (#345). The three lines are Get-Mordecai.cmd's and the Windows
# Update icon's too (tests/lint/installer.mjs holds them). The Update icon sets MORDECAI_DIR to the folder it was written in.
if [ -n "$DEST" ] && [ ! -d "$DEST" ] && [ -e "$TOOLS/app-dir" ] && [ ! -d "$HOME/Mordecai" ]; then
  echo "Setup stopped: Mordecai isn't in \"$DEST\" any more."
  echo "If you moved that folder, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published and remembers the new place, so Update Mordecai works again."
  echo "If you deleted it, double-click Uninstall Mordecai, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link."
  exit 1
fi
# Not Documents: that is often kept in iCloud, which would sync thousands of build files.
[ -n "$DEST" ] && [ -d "$DEST" ] || DEST="$HOME/Mordecai"

# The newest release's tag, such as v1.8.0, or nothing when there is none or GitHub didn't answer.
# GitHub's releases/latest page sends you on to the newest release, so its tag is read from where that
# lands, with none of the hourly limit GitHub puts on lookups. check-update-mac.sh follows the same rule.
latest_release() {
  local url
  url="$(curl -fsSLI -m 30 -o /dev/null -w '%{url_effective}' "https://github.com/$1/releases/latest" 2>/dev/null)" || return 0
  printf '%s\n' "${url##*/releases/tag/}" | grep -Ex 'v[0-9]+\.[0-9]+\.[0-9]+' || true
}
TAG=""
[ -n "${MORDECAI_ARCHIVE:-}" ] || [ -n "${MORDECAI_BRANCH:-}" ] || TAG="$(latest_release "$REPO")"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [ -n "${MORDECAI_ARCHIVE:-}" ]; then
  echo "Using the Mordecai zip $MORDECAI_ARCHIVE"
  # Nothing is downloaded here, so a failure is about the file, not the connection.
  got() { cp "$MORDECAI_ARCHIVE" "$WORK/mordecai.zip" || { echo "Setup stopped: couldn't read the Mordecai zip $MORDECAI_ARCHIVE."; exit 1; }; }
else
  if [ -n "$TAG" ]; then
    echo "Downloading Mordecai ${TAG#v}..."
    URL="https://github.com/$REPO/archive/refs/tags/$TAG.zip"
  else
    echo "Downloading the latest Mordecai..."
    URL="https://github.com/$REPO/archive/refs/heads/$BRANCH.zip"
  fi
  got() { curl -fsSL -o "$WORK/mordecai.zip" "$URL"; }
fi
if ! got; then
  echo "Setup stopped: couldn't download Mordecai. Check your internet connection and try again."
  exit 1
fi
unzip -q "$WORK/mordecai.zip" -d "$WORK/x"
SRC="$(find "$WORK/x" -mindepth 1 -maxdepth 1 -type d | head -1)"

if [ ! -d "$DEST" ]; then
  echo "Putting Mordecai in $DEST"
  mv "$SRC" "$DEST"
else
  echo "Updating your Mordecai in $DEST"
  (cd "$SRC" && tar -cf - --exclude ./.git --exclude ./generated --exclude ./node_modules --exclude ./dist --exclude ./ms.config.json --exclude ./gestalt.config.json .) \
    | (cd "$DEST" && tar -xf -) || { echo "Setup stopped: couldn't copy the new version into $DEST."; exit 1; }
  # A copy set up with 1.13.2 or earlier has no gestalt.config.json: the release's empty one goes in, only when the app folder has none.
  [ -e "$DEST/gestalt.config.json" ] || [ ! -e "$SRC/gestalt.config.json" ] || cp "$SRC/gestalt.config.json" "$DEST/gestalt.config.json" \
    || { echo "Setup stopped: couldn't copy the new version into $DEST."; exit 1; }
fi

MORDECAI_ENTRY="$MORDECAI_ENTRY" MORDECAI_REPO="$REPO" MORDECAI_BRANCH="$BRANCH" bash "$DEST/scripts/install/install-mac.sh"
