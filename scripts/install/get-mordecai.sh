#!/bin/bash
# Mac: downloads the latest Mordecai and starts its installer. Paste this line into Terminal:
#   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh)"
# (bash -c, not a pipe into bash, so the installer can still ask its questions in Terminal.)
# First run: puts Mordecai in a Mordecai folder in your home folder. Later runs: update that folder,
# keeping what makes the app yours (ms.config.json, generated, the Git history), then publish.
set -euo pipefail

# The installer records where it put the app and where updates come from, so every way of
# updating finds the same copy instead of making a second app.
TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"
setting() { head -1 "$TOOLS/$1" 2>/dev/null || true; }
REPO="${MORDECAI_REPO:-$(setting repo)}"; REPO="${REPO:-parthalon025/mordecai}"
BRANCH="${MORDECAI_BRANCH:-$(setting branch)}"; BRANCH="${BRANCH:-main}"
DEST="${MORDECAI_DIR:-$(setting app-dir)}"
# Not Documents: that is often kept in iCloud, which would sync thousands of build files.
[ -n "$DEST" ] && [ -d "$DEST" ] || DEST="$HOME/Mordecai"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "Downloading the latest Mordecai..."
if ! curl -fsSL -o "$WORK/mordecai.zip" "https://github.com/$REPO/archive/refs/heads/$BRANCH.zip"; then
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
  (cd "$SRC" && tar -cf - --exclude ./.git --exclude ./generated --exclude ./node_modules --exclude ./dist --exclude ./ms.config.json .) \
    | (cd "$DEST" && tar -xf -) || { echo "Setup stopped: couldn't copy the new version into $DEST."; exit 1; }
fi

MORDECAI_REPO="$REPO" MORDECAI_BRANCH="$BRANCH" bash "$DEST/scripts/install/install-mac.sh"
