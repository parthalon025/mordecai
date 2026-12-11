#!/bin/bash
# Mac: removes Mordecai from this computer. Double-click Uninstall Mordecai on the desktop (the installer
# puts it there and in its setup folder), or paste this line into Terminal:
#   for u in https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/uninstall-mac.sh https://github.com/parthalon025/mordecai/releases/download/installer/uninstall-mac.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) /bin/bash -c "$s";; *) echo "Uninstall stopped: couldn't download Mordecai's uninstaller, so nothing was removed. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address)."; (exit 1);; esac
# It asks once, then removes the weekly update check, the Update and Uninstall Mordecai icons, the app
# folder and the setup folder. It never touches your data (the Team Strengths Tracker folder in your
# OneDrive), and the app stays published in Microsoft 365. It removes only folders it can tell are
# Mordecai's. See INSTALL.md.
set -u

# Runs from a temporary copy, so removing the folder this file is in never cuts it off mid-run.
SELF="${BASH_SOURCE[0]:-}"
if [ -n "$SELF" ] && [ -f "$SELF" ] && [ "${MORDECAI_UNINSTALL_COPY:-}" != "$SELF" ]; then
  COPY="$(mktemp "${TMPDIR:-/tmp}/mordecai-uninstall.XXXXXX")" && cp "$SELF" "$COPY" &&
    MORDECAI_UNINSTALL_COPY="$COPY" exec /bin/bash "$COPY" "$@"
fi
if [ -n "${MORDECAI_UNINSTALL_COPY:-}" ]; then trap 'rm -f "$MORDECAI_UNINSTALL_COPY"' EXIT; fi
cd "$HOME" 2>/dev/null || cd /

TITLE="Uninstall Mordecai"
# The same places the installer uses.
TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"
setting() { head -1 "$TOOLS/$1" 2>/dev/null; }
APP_DIR="${MORDECAI_DIR:-$(setting app-dir)}"
[ -n "$APP_DIR" ] && [ -d "$APP_DIR" ] || APP_DIR="$HOME/Mordecai"
LABEL="com.mordecai.update-check"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DESKTOP="$HOME/Desktop"
ICONS=("Update Mordecai.command" "Uninstall Mordecai.command")
# What the installer puts in the setup folder. Only these are removed from it. Setup's own Git Credential Manager counts (gcm, its mark
# gcm-version, and what a stopped download leaves, gcm-unpack and gcm-download.tar.gz) and its own Node.js count the same way (node, its
# mark node-version, node-unpack and node-download.tar.gz): a folder holding only a mark is still Mordecai's. A folder named node is not a
# mark, so the Manager's own folder of that name never makes a folder Mordecai's.
SETUP_FILES=(app-dir installed-version repo branch gestalt check-updates share-later "Update Mordecai.command" "Uninstall Mordecai.command" check-update.sh package.json package-lock.json ms-error.txt node_modules gcm-version gcm gcm-unpack gcm-download.tar.gz node-version node node-unpack node-download.tar.gz)
SETUP_MARKS=(app-dir installed-version "Update Mordecai.command" "Uninstall Mordecai.command" check-update.sh node_modules/@microsoft/cmr-cli node_modules/@microsoft/managed-apps-cli gcm-version gcm/git-credential-manager node-version)

# Prints the full path of folder $1, or fails when it may not be removed: empty or not a full path, not
# a folder, the top of a disk, your home folder or a folder holding it, or one of the folders macOS keeps
# your files in (OneDrive and iCloud Drive included).
removable() {
  local p home
  case "${1:-}" in /?*) ;; *) return 1 ;; esac
  p="$(cd "$1" 2>/dev/null && pwd -P)" || return 1
  home="$(cd "$HOME" 2>/dev/null && pwd -P)" || return 1
  case "$p" in
    / | /Users | "$home" | "$home/Desktop" | "$home/Documents" | "$home/Downloads" | "$home/Library") return 1 ;;
  esac
  case "$home/" in "$p"/*) return 1 ;; esac
  # The top of another disk, of a cloud drive, or of an iCloud Drive app folder.
  case "$p" in /Volumes/*/*) ;; /Volumes/*) return 1 ;; esac
  case "$p" in "$home/Library/CloudStorage/"*/*) ;; "$home/Library/CloudStorage"*) return 1 ;; esac
  case "$p" in "$home/Library/Mobile Documents/"*/*) ;; "$home/Library/Mobile Documents"*) return 1 ;; esac
  printf '%s\n' "$p"
}

say() { printf '%s\n' "$1"; MSG="$MSG$1
"; }

popup() { # popup "icon": shows MSG with Cancel and Uninstall buttons, or OK when icon is "note"
  if [ "$1" = note ]; then
    osascript -e 'on run argv' -e 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"OK"} default button "OK"' \
      -e 'end run' "$MSG" "$TITLE" >/dev/null 2>&1
  else
    osascript -e 'on run argv' \
      -e 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"Cancel", "Uninstall"} default button "Cancel" cancel button "Cancel" with icon caution' \
      -e 'end run' "$MSG" "$TITLE" >/dev/null 2>&1
  fi
}

# ---- What is on this computer ----

HAS_CHECK=""
if [ -f "$PLIST" ] || launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then HAS_CHECK=yes; fi
HAS_ICONS=""
for n in "${ICONS[@]}"; do [ -e "$DESKTOP/$n" ] && HAS_ICONS=yes; done
# The app folder counts as Mordecai's only when it holds Mordecai's own installer files.
APP=""; NOT_APP=""
if P="$(removable "$APP_DIR")" && [ -f "$P/Install-Mordecai.command" ] && [ -f "$P/scripts/install/install-mac.sh" ] && [ -f "$P/package.json" ]; then
  APP="$P"
elif [ -d "$APP_DIR" ]; then
  NOT_APP="$APP_DIR"
fi
SETUP=""
if P="$(removable "$TOOLS")"; then
  for n in "${SETUP_MARKS[@]}"; do [ -e "$P/$n" ] && SETUP="$P"; done
fi

left_alone() {
  [ -n "$NOT_APP" ] && say "" && say "Left alone: $NOT_APP. It doesn't look like a Mordecai app folder, so nothing in it was removed."
  [ -n "${KEPT:-}" ] && say "" && say "Left alone: $KEPT. It also holds files Mordecai didn't put there; everything Mordecai put there is removed."
  return 0
}

MSG=""
if [ -z "$HAS_CHECK$HAS_ICONS$APP$SETUP" ]; then
  say "Mordecai isn't installed on this computer, so there's nothing to remove."
  left_alone
  popup note
  exit 0
fi

# ---- Ask once ----

say "Uninstall Mordecai from this computer?"
say ""
say "This removes:"
[ -n "$HAS_CHECK" ] && say "  - the weekly check for new versions"
[ -n "$HAS_ICONS" ] && say "  - the Mordecai icons on your desktop (Update Mordecai, Uninstall Mordecai)"
[ -n "$APP" ] && say "  - the app folder: $APP"
[ -n "$SETUP" ] && say "  - the setup folder: $SETUP"
say ""
say "It never touches your data: the Team Strengths Tracker folder in your OneDrive stays."
say "Mordecai also stays published in Microsoft 365, so the people you shared it with can still open it. But this computer can't update it any more: installing Mordecai again later publishes a new copy instead."
if ! popup ask; then
  printf '\nUninstall cancelled. Nothing was removed.\n'
  exit 0
fi

# ---- Remove ----

printf '\nRemoving Mordecai...\n'
LEFT=""
note_left() { LEFT="$LEFT
  - $1"; }

if [ -n "$HAS_CHECK" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1
  rm -f "$PLIST"
  if [ -e "$PLIST" ] || launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then note_left "the weekly check ($PLIST)"; fi
fi
for n in "${ICONS[@]}"; do
  if [ -e "$DESKTOP/$n" ]; then rm -f "$DESKTOP/$n"; [ -e "$DESKTOP/$n" ] && note_left "$DESKTOP/$n"; fi
done
if [ -n "$APP" ]; then
  rm -rf "$APP" 2>/dev/null
  [ -e "$APP" ] && note_left "$APP"
fi
# The setup folder goes only once it's empty: anything else in it stays.
KEPT=""
if [ -n "$SETUP" ]; then
  for n in "${SETUP_FILES[@]}"; do rm -rf "${SETUP:?}/$n" 2>/dev/null; done
  rmdir "$SETUP" 2>/dev/null
  if [ -e "$SETUP" ]; then
    busy=""
    for n in "${SETUP_FILES[@]}"; do [ -e "$SETUP/$n" ] && busy=yes; done
    if [ -n "$busy" ]; then note_left "$SETUP"; else KEPT="$SETUP"; fi
  fi
fi

# ---- Say how it went ----

MSG=""
printf '\n'
if [ -z "$LEFT" ]; then
  say "Mordecai is uninstalled from this computer."
else
  say "Mordecai is uninstalled from this computer, except for these, which couldn't be removed:$LEFT"
  say "A program may still be using them. Close it, then delete them yourself."
fi
left_alone
say ""
say "Your data stays in the Team Strengths Tracker folder in your OneDrive, and Mordecai stays published in Microsoft 365: the people you shared it with can still open it."
popup note
exit 0
