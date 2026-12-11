#!/bin/bash
# Mordecai setup for Mac. Double-click Install-Mordecai.command in the app folder, which runs this.
# Questions come up in Mac dialog boxes; the Terminal window shows progress and the connector questions.
# Safe to run again: steps that are already done are skipped. See INSTALL.md.
# MORDECAI_ENTRY (set by get-mordecai.sh; frozen, docs/adr/0016) says how this run started: terminal-line (the pasted Terminal line) or
# update-icon (the Update Mordecai icon). Every pause and recoverable stop that says how to run setup again names that way
# (rerun_words, rerun_copy below); empty, unknown or no marker (Install-Mordecai.command) gives today's words.
set -u

APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$APP_DIR" || exit 1

TOOLS="${MORDECAI_SETUP_DIR:-$HOME/.mordecai-setup}"   # where Microsoft's `ms` tool goes, outside the app
# Microsoft's setup tool, pinned: the one whose code generator writes for the SDK in package.json
# (tests/lint/installer.mjs checks all three installers name the same one, and that it is the version
# package.json lists, so the tool's own package.json edit during registering changes nothing).
CLI_PACKAGE="${MORDECAI_CLI_PACKAGE:-@microsoft/cmr-cli@1.1.0}"
SETUP_CHECK="$APP_DIR/scripts/install/setup-check.mjs"
MS="$TOOLS/node_modules/.bin/ms"
MS_ERRORS="$TOOLS/ms-error.txt"   # what the last ms call printed on its error stream (ms_call)
GIT_ERRORS="$TOOLS/git-error.txt" # what the last upload printed on its error stream (git_call)
NPM_ERRORS="$TOOLS/npm-error.txt" # the error text of an npm call's last run, for its stop (npm_call; stop deletes it)
trap 'rm -f "$MS_ERRORS" "$GIT_ERRORS" "$NPM_ERRORS"' EXIT   # the setup folder keeps only the tool, as on Windows
# Setup's commits are never signed: a computer whose Git signs every commit, with no signer that works here, would stop setup
# at "Couldn't save your copy", and the setup tool's own commit (ms app init) with it. Every Git run from here inherits this.
GIT_SETTINGS="${GIT_CONFIG_COUNT:-0}"
case "$GIT_SETTINGS" in '' | *[!0-9]*) GIT_SETTINGS=0 ;; esac
export "GIT_CONFIG_KEY_$GIT_SETTINGS=commit.gpgsign" "GIT_CONFIG_VALUE_$GIT_SETTINGS=false" "GIT_CONFIG_COUNT=$((GIT_SETTINGS + 1))"
# The pinned downloads (docs/adr/0021): program, version, platform-chip, SHA-256 and the publisher's file name, one per line, in this
# copy's scripts/install/downloads.txt, or the list MORDECAI_DOWNLOADS names. MORDECAI_DOWNLOAD_DIR (the installer harness, tests/installer)
# stands in for the publisher: the listed file is copied from that folder in place of curl; the hash, unpack and run checks run either way.
DOWNLOADS="${MORDECAI_DOWNLOADS:-$APP_DIR/scripts/install/downloads.txt}"
DOWNLOADS_ANNOUNCED=""   # read_pin says once per run that MORDECAI_DOWNLOADS named the list
DOWNLOADS_LINE=""        # and keeps that line, so the Node.js question can lead with it
# A download gives up when it can't connect within DOWNLOAD_CONNECT_WAIT seconds, or when the transfer stays below DOWNLOAD_LOW_SPEED
# bytes a second for DOWNLOAD_LOW_SPEED_TIME seconds. The two Windows shells name the same three; the installer lint holds them equal.
DOWNLOAD_CONNECT_WAIT=30
DOWNLOAD_LOW_SPEED=1000
DOWNLOAD_LOW_SPEED_TIME=60
# The Node.js floor: the one place this installer names it, the same number as the two Windows shells' (the installer lint holds them
# equal). Every Node.js sentence builds its number from it.
NODE_FLOOR=24
# Node.js's releases on nodejs.org (spec #361). The download follows no redirect: the release folder answers the file itself.
NODE_RELEASES="https://nodejs.org/dist"
# Git Credential Manager's releases on GitHub (spec #369). GitHub answers a release download with one redirect to its download host, so
# the fetch follows redirects over HTTPS only, at most this many, and must end there (docs/adr/0021).
GCM_RELEASES="https://github.com/git-ecosystem/git-credential-manager/releases/download"
GCM_REDIRECT_HOST="release-assets.githubusercontent.com"
GCM_MOST_REDIRECTS=1
# The original author's app: a copy still carrying this id hasn't been registered as the user's own yet.
ORIGINAL_APP_ID="ae965b09-e8d9-4df7-838a-94b9628c18d7"
# The six connectors every copy needs. Microsoft Copilot Studio is optional: only an organization with its own Gestalt adds it
# (docs/adr/0002), because it is the one connector Microsoft's default allowed list leaves out, so on most organizations adding
# it fails and would stop a default install at its last connector.
CONNECTORS=(onedriveforbusiness excelonlinebusiness microsoftforms office365 sharepointonline office365users)
GESTALT_CONNECTOR=microsoftcopilotstudio
TITLE="Mordecai setup"
REPO="${MORDECAI_REPO:-parthalon025/mordecai}"   # where updates come from
# Updates download the newest release; this branch is where the updater script comes from, and what
# they download before the first release exists.
BRANCH="${MORDECAI_BRANCH:-main}"
APP_VERSION="$(grep -Eo 'version: "[0-9]+\.[0-9]+\.[0-9]+"' src/lib/versions.ts 2>/dev/null | head -1 | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+')"
# Already registered as this person's own app and published once (installed-version is written after the
# first publish): this run is an update. A first install that stopped after registering runs again as a
# first install: registering is still skipped, and the sharing question still comes.
# Read again after put-back (#348).
update_rule() {
  if [ -f ms.config.json ] && ! grep -q "$ORIGINAL_APP_ID" ms.config.json && [ -f "$TOOLS/installed-version" ]; then UPDATE=yes; else UPDATE=no; fi
}
update_rule

# Does this organization have its own Gestalt, so Copilot Studio gets connected? An explicit answer: MORDECAI_GESTALT (1, yes, true
# or on asks for it; anything else, such as 0 or no, doesn't), else the answer remembered in the setup folder ('gestalt': yes or
# no). Nothing is asked: a default install never connects it. install-windows.ps1 and install-windows.mjs decide it the same way.
# Trimmed at the ends only, as the other two installers trim it (a space inside the answer is no).
GESTALT_ANSWER="$(printf '%s' "${MORDECAI_GESTALT:-}" | tr '[:upper:]' '[:lower:]' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
[ -n "$GESTALT_ANSWER" ] || GESTALT_ANSWER="$(head -1 "$TOOLS/gestalt" 2>/dev/null | tr '[:upper:]' '[:lower:]' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
case "$GESTALT_ANSWER" in 1|yes|true|on) WANT_GESTALT=yes ;; *) WANT_GESTALT=no ;; esac
GESTALT_LINE=""
[ "$WANT_GESTALT" = no ] || GESTALT_LINE="
  - allowed Microsoft Copilot Studio too, for your organization's own Gestalt (if Microsoft refuses it, setup goes on and Ask Gestalt stays off)"

# ---- Dialogs (text goes in as arguments, never into the AppleScript itself) ----

# A line break: the Module's words come one paragraph a line, and a dialog shows them with a blank line between.
NL='
'

info() {
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"OK"} default button "OK"' \
    -e 'end run' "$1" "$TITLE" >/dev/null 2>&1
}

# confirm "message" "button": true when the person clicks the button, false on Cancel.
confirm() {
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title (item 3 of argv) buttons {"Cancel", item 2 of argv} default button 2 cancel button 1' \
    -e 'end run' "$1" "$2" "$TITLE" >/dev/null 2>&1
}

# ask "question" "default": prints the answer; fails on Cancel.
ask() {
  osascript -e 'on run argv' \
    -e 'set r to display dialog (item 1 of argv) default answer (item 2 of argv) with title (item 3 of argv) buttons {"Cancel", "OK"} default button "OK" cancel button "Cancel"' \
    -e 'return text returned of r' \
    -e 'end run' "$1" "$2" "$TITLE" 2>/dev/null
}

# choose "question" "option 1" "option 2" ...: prints the chosen option; fails on Cancel.
choose() {
  osascript -e 'on run argv' \
    -e 'set r to choose from list (items 2 thru -1 of argv) with title "Mordecai setup" with prompt (item 1 of argv) default items {item 2 of argv}' \
    -e 'if r is false then error number -128' \
    -e 'return item 1 of r' \
    -e 'end run' "$@" 2>/dev/null
}

step() { printf '\n==== %s\n' "$1"; }

# The words that tell the Manager how to run setup again, in the way they came in (MORDECAI_ENTRY; spec #305). The one table is
# setup-check.mjs RERUN_TABLE; rerun_words asks it (every stop after Node.js is known to work), and falls back to the copy below when Node.js
# can't run it. The stops and pauses before Node.js is known to work (the Git stops, the Node.js question and its stops) use the copy
# directly: tests/lint/installer-rerun.mjs runs it against the table for every entry. Nothing else in this file says how to run setup again.
rerun_words() {
  node "$SETUP_CHECK" rerun-words mac "${MORDECAI_ENTRY:-}" "$(shown_folder)" 2>/dev/null || rerun_copy
}
# rerun-copy-begin
# shown_folder: the Mordecai folder as a sentence shows it. No sentence of the Node.js or Git step may show the home folder (spec #361, so a
# screenshot is safe), so a folder under it is written with a literal ~ (Finder's Go to Folder, Shift-Command-G, takes ~/Mordecai). The
# tilde sits in a variable so bash can't expand it back to the home folder.
shown_folder() {
  local tilde='~'
  case "$APP_DIR" in
    "${HOME:-/nonexistent}") printf '%s' "$tilde" ;;
    "${HOME:-/nonexistent}"/*) printf '%s' "$tilde${APP_DIR#"$HOME"}" ;;
    *) printf '%s' "$APP_DIR" ;;
  esac
}
rerun_copy() {
  local entry
  entry="$(printf '%s' "${MORDECAI_ENTRY:-}" | tr '[:upper:]' '[:lower:]' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  case "$entry" in
    terminal-line) printf 'paste the Terminal line again, or double-click Install-Mordecai in your Mordecai folder ("%s")' "$(shown_folder)" ;;
    update-icon) printf 'double-click Update Mordecai again, or Install-Mordecai in your Mordecai folder ("%s")' "$(shown_folder)" ;;
    *) printf 'double-click Install-Mordecai again' ;;
  esac
}
# rerun_first: the phrase with a capital first letter, for a sentence that starts with it.
rerun_first() {
  rerun_copy | awk '{ print toupper(substr($0, 1, 1)) substr($0, 2) }'
}
# rerun-copy-end

# stop "text" [fresh]: with a second word, running again would stop at the same place (the text says to start over, or it names the way
# in itself), so the dialog doesn't say it picks up where it stopped.
stop() {
  printf '\nSetup stopped: %s\n' "$1"
  AGAIN=""
  [ -n "${2:-}" ] || AGAIN=" You can fix the problem and $(rerun_words): it picks up where it stopped."
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title (item 2 of argv) buttons {"OK"} default button "OK" with icon caution' \
    -e 'end run' "Setup stopped.

$1

The Terminal window shows the details.$AGAIN" "$TITLE" >/dev/null 2>&1
  rm -f "$NPM_ERRORS"   # npm's error text, kept by npm_call for this stop, goes after the stop is made
  exit 1
}

# tool_said "Git said" "text": " Git said: <the text's first non-empty line>" (nothing when the text has none), with the home folder
# shown as a literal ~ (Apple's lines can carry the path when Xcode lives under the Manager's Applications folder). The tilde sits in a
# variable so bash doesn't expand it back to the home folder (bash 3.2 and 5 differ on a quoted one in a replacement).
tool_said() {
  local line tilde='~'
  line="$(printf '%s\n' "$2" | tr -d '\r' | awk 'NF { print; exit }')"
  [ -z "$HOME" ] || line="${line//"$HOME"/$tilde}"
  [ -z "$line" ] || printf ' %s: %s' "$1" "$line"
}

cancelled() { printf '\nSetup cancelled. Nothing more was changed.\n'; exit 0; }

first_url() { grep -Eo 'https://[^[:space:]"'"'"'<>]+' | head -1; }

# Every call to Microsoft's setup tool goes through ms_call (by way of ms_with_retry or ms_read, below), each argument written out at
# the call site. Standard input and output stay on the Terminal window, where the tool asks its questions and signs in. Its error
# stream goes through tee to ms-error.txt in the setup folder and on to the window as it comes, so a stop can add what Microsoft
# said (ms_said).
# FORCE_COLOR=1 keeps the tool's errors red in the file, which is how that line is found. The exit code is the tool's.
# CI is left out because the tool reads CI=true (which GitHub Actions and deployment pipelines set) as "sign in as a
# service principal", and then refuses every call but --version with a service-principal error. The unset is in the tool's
# own subshell, so the rest of setup (Git, npm, Node.js) keeps CI.
# The sign-in (auth login) runs under the sign-in's time limit (spec #354, #357): in the same subshell, the setup Module's runner
# (setup-check.mjs tee-errors) starts the tool itself, with no shell and this environment unchanged, keeps its error stream in
# ms-error.txt and shows it on the window as it comes (without colour). When the browser never comes back, the runner ends the tool and
# every program it started, writes its marker to ms-error.txt only and exits 124: sign_in_stop then gives the time-limit stop, and no retry
# follows. The call stays in setup's process group, so Ctrl+C and closing the window end it as before.
# The new computer's list read (app list; spec #344, #351) goes to the Module's app-list the same way: it runs the tool under the list's
# time limit (LIST_WAIT_SECONDS), keeps its error stream in ms-error.txt and prints the question, or the list-failed line, on standard
# output; the exit code is app-list's (0 a question, 1 no app, 3 the read failed). Read it with ms_read.
# GitHub Actions runs this function by itself under bash 3.2 (.github/workflows/ci.yml): keep its name and keep it to one function.
ms_call() {
  local status
  if [ "${1:-} ${2:-}" = "auth login" ]; then
    ( unset CI; FORCE_COLOR=1 exec node "$SETUP_CHECK" tee-errors "$MS_ERRORS" "$MS" "$@" )
    return $?
  fi
  if [ "${1:-} ${2:-}" = "app list" ]; then
    ( unset CI; FORCE_COLOR=1 exec node "$SETUP_CHECK" app-list mac "$MS_ERRORS" "$MS" "$@" )
    return $?
  fi
  { ( unset CI; FORCE_COLOR=1 exec "$MS" "$@" ) 2>&1 1>&3 3>&- | tee "$MS_ERRORS" >&2; status=${PIPESTATUS[0]}; } 3>&1
  return "$status"
}

# use_retry_env: what retry-env printed ($1), for the rest of this run. The one reader of retry-env's output (ms_with_retry, npm_call
# and upload_through_proxy call it). Each line is read with IFS='=' read -r, and only a name on the fixed list (setup-check.mjs RETRY_NAMES_MAC: the proxy
# variables in both letter cases, NODE_USE_ENV_PROXY, NODE_OPTIONS) is exported, as it is: nothing it prints ever runs as shell code
# (no eval, no source; #379). Every other line is shown on the Terminal window. Call it in this shell, never in a subshell (no $(...)
# and no pipe), so what it exports lasts. Nothing is saved outside the run.
use_retry_env() {
  local name value
  while IFS='=' read -r name value; do
    case "$name" in
      HTTPS_PROXY | https_proxy | HTTP_PROXY | http_proxy | NO_PROXY | no_proxy | NODE_USE_ENV_PROXY | NODE_OPTIONS) export "$name=$value" ;;
      '') ;;
      *) printf '%s%s\n' "$name" "${value:+=$value}" ;;
    esac
  done <<< "$1"
}

# ms_with_retry: how every setup tool call that isn't read goes (ms_read reads): ms_call, and when the call failed on a certificate
# Node.js doesn't trust or couldn't reach the service (setup-check.mjs tool-cause reads the line error-line gives: certificate, or
# unreachable asked as the cause network), one more try, as npm_call's: retry-env tool <cause> says what to export for the rest of this
# run (NODE_OPTIONS with the trust option; the Mac's proxy, or the run's own HTTPS_PROXY for the tool, with NO_PROXY and
# NODE_USE_ENV_PROXY) and the lines to show, the sign-in line too before a repeated auth login. Registering is tried again only while
# this copy has no ms.config.json. No retry applies to any other line, or when retry-env finds nothing the run doesn't have yet. It
# runs in this shell (never in a subshell), so what it exports lasts. The exit code is the tool's, from the last try.
ms_with_retry() {
  local status said cause retry sign_in=""
  ms_call "$@"
  status=$?
  [ "$status" -ne 0 ] || return 0
  [ "${1:-} ${2:-}" != "app init" ] || [ ! -f ms.config.json ] || return "$status"
  said="$(node "$SETUP_CHECK" error-line 2>/dev/null < "$MS_ERRORS")" || return "$status"
  case "$(printf '%s\n' "$said" | node "$SETUP_CHECK" tool-cause 2>/dev/null)" in
    certificate) cause=certificate ;;
    unreachable) cause=network ;;
    *) return "$status" ;;
  esac
  [ "${1:-} ${2:-}" != "auth login" ] || sign_in=sign-in
  retry="$(node "$SETUP_CHECK" retry-env tool "$cause" ${sign_in:+"$sign_in"} 2>/dev/null)" || return "$status"
  use_retry_env "$retry"
  ms_call "$@"
}

# ms_read: ms_call whose standard output is what it returns, without colour codes (whether anyone is signed in, the app's
# link, a share link). Only for calls that ask nothing.
ms_read() {
  ms_call "$@" | sed $'s/\033\\[[0-9;?]*[ -/]*[@-~]//g'
  return "${PIPESTATUS[0]}"
}

# git_call: ms_call's twin for setup's upload (git push). Standard input and output stay on the Terminal window; Git's error
# stream (Git Credential Manager's lines too) goes through tee to git-error.txt in the setup folder and on to the window as it
# comes, so a stop can say why the upload failed (setup-check.mjs upload-stop). Git's own console question for a user name is
# off (GIT_TERMINAL_PROMPT=0): no one can answer it for Microsoft's host, so a sign-in that didn't finish ends in a stop instead of
# a wait. Credential Manager's sign-in window is not affected. The exit code is Git's.
git_call() {
  local status
  { ( export GIT_TERMINAL_PROMPT=0; exec git "$@" ) 2>&1 1>&3 3>&- | tee "$GIT_ERRORS" >&2; status=${PIPESTATUS[0]}; } 3>&1
  return "$status"
}

# upload_through_proxy: the upload's network step (#377, #382), after a failed push: when Git couldn't connect or a proxy refused,
# retry-env git (it reads git-error.txt) says whether the upload can go a different way (the proxy this Mac is set to use, the addresses
# it leaves out, with the trust option) and what to export for the rest of this run (use_retry_env). Exit 0 when it did, so the loop
# uploads once more; 1 when nothing applies. It runs in this shell (never in a subshell), so what it exports lasts.
upload_through_proxy() {
  local answer
  answer="$(node "$SETUP_CHECK" retry-env git < "$GIT_ERRORS" 2>/dev/null)" || return 1
  [ -n "$answer" ] || return 1
  use_retry_env "$answer"
}

# upload_remote: the remote setup uploads to: the one this copy's branch tracks, else origin (the name Microsoft's setup tool gives
# the remote it links), else nothing. Never the first in Git's list, which Git sorts by name: a remote the person added could come first.
upload_remote() {
  local branch tracked=""
  branch="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)"
  [ -z "$branch" ] || tracked="$(git config --get "branch.$branch.remote" 2>/dev/null)"
  if [ -n "$tracked" ] && git remote | grep -Fxq -- "$tracked"; then printf '%s' "$tracked"
  elif git remote | grep -Fxq origin; then printf origin; fi
}

# What a stop adds after its plain words when the ms call before it failed: "Microsoft said: <line>" after a blank line
# (setup-check.mjs error-line reads ms-error.txt). Nothing when the tool said nothing a person can use.
ms_said() {
  local said
  said="$(node "$SETUP_CHECK" error-line 2>/dev/null < "$MS_ERRORS")" || return 0
  printf '\n\nMicrosoft said: %s' "$said"
}

# ms_stop "first sentence" "advice" ["account sentence"]: the stop after a failed setup tool call. Its first sentence (what didn't happen),
# then the lead for the tool's line (setup-check.mjs tool-lead: a certificate the network showed, or a service it couldn't reach) in place
# of the advice; any other line, a failed or crashed check too, keeps the advice as it always was ("" for a stop that has none). The
# account sentence, when one is given (#359), follows; "Microsoft said:" follows either way.
ms_stop() {
  local said lead words="$1"
  said="$(node "$SETUP_CHECK" error-line 2>/dev/null < "$MS_ERRORS")" || said=""
  if [ -n "$said" ] && lead="$(printf '%s\n' "$said" | node "$SETUP_CHECK" tool-lead 2>/dev/null)" && [ -n "$lead" ]; then words="$1 $lead"
  elif [ -n "$2" ]; then words="$1 $2"; fi
  if [ -n "${3:-}" ]; then words="$words $3"; fi
  stop "$words$(ms_said)"
}

# module_stop "fallback clause" <ms-stop words...>: the stop after a failed register or sign-in call (spec #281): setup-check.mjs ms-stop reads
# ms-error.txt and gives the whole stop, the sentence and its "Microsoft said:" paragraph (the Git Credential Manager stop and the
# certificate and connection leads are its first readings). The shell holds only the fallback clause, used when the Module cannot run
# (the "Microsoft said:" line follows it, as for any stop).
module_stop() {
  local fallback="$1" words
  shift
  if words="$(node "$SETUP_CHECK" ms-stop "$@" mac "$fallback" 2>/dev/null < "$MS_ERRORS")" && [ -n "$words" ]; then stop "$words"; fi
  stop "$fallback$(ms_said)"
}

# register_stop with-id|no-id: the stop after a failed app init, with an environment ID or without one. Its account sentence names the
# account setup-check.mjs account read ($ACCOUNT, #359; "" gives the unnamed form).
register_stop() { module_stop "Microsoft didn't register the app." register "$1" --account "${ACCOUNT:-}"; }

# sign_in_stop: the stop after a failed sign-in (spec #281, ticket #294); the step has no path word.
sign_in_stop() { module_stop "Sign-in didn't finish." sign-in; }

# gcm_state: what setup-check.mjs gcm-state says, read the way every route reads it (gcmReading). GCM_KIND is ready, missing, wont-start or
# not-set-up (GCM_HELPER then holds the helper value for the program it found), only on exit 0 with a known word; else GCM_KIND is
# empty, which means go on as today (the check couldn't run; the setup tool's own check still stands behind it).
gcm_state() {
  local answer
  GCM_KIND=""
  GCM_HELPER=""
  answer="$(node "$SETUP_CHECK" gcm-state 2>/dev/null)" || return 0
  case "$answer" in
    ready | missing | wont-start) GCM_KIND="$answer" ;;
    "not-set-up !'"?*) GCM_KIND=not-set-up GCM_HELPER="${answer#not-set-up }" ;;
  esac
}

# gcm_stop <kind> [<curl exit code>]: the Git Credential Manager stop for this Mac (setup-check.mjs gcm-stop: missing, wont-start, or
# a kind fetch_pinned left in FETCH_STOP; a failed download hands on curl's exit code too, FETCH_CODE, so the stop names this Mac's proxy
# when it was the way), or, when the Module prints nothing, a stop that names no program and asks for an issue (the maintainer's move).
gcm_stop() {
  local words
  words="$(node "$SETUP_CHECK" gcm-stop mac "$1" ${2:+"$2"} 2>/dev/null)" || words=""
  [ -n "$words" ] || words="Setup couldn't finish getting ready to sign in. Please open an issue on Mordecai's GitHub page with the text in the Terminal window."
  stop "$words"
}

# gcm_use_helper <helper value>: setup's own Git calls, and every setup tool call, use that Git Credential Manager for this run only,
# through two more per-process Git settings after the ones above: an empty credential.helper, which clears the helpers Git found
# before it, then the helper value (setup-check.mjs gcm-helper's !'<full path>' form). Every Git run and setup tool call from here
# inherits them; no Git settings file is written. The caller checks once more (gcm_state): when it still isn't ready, setup goes
# on and the registration stop names the cause.
gcm_use_helper() {
  GIT_SETTINGS="$GIT_CONFIG_COUNT"
  export "GIT_CONFIG_KEY_$GIT_SETTINGS=credential.helper" "GIT_CONFIG_VALUE_$GIT_SETTINGS=" \
    "GIT_CONFIG_KEY_$((GIT_SETTINGS + 1))=credential.helper" "GIT_CONFIG_VALUE_$((GIT_SETTINGS + 1))=$1" \
    "GIT_CONFIG_COUNT=$((GIT_SETTINGS + 2))"
}

# mac_chip: this Mac's chip as the downloads list names it (darwin-arm64, darwin-x64), or nothing when it can't be told. sysctl
# comes first: it says 1 on Apple silicon, under Rosetta too, where uname -m says x86_64.
mac_chip() {
  if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then
    printf darwin-arm64
    return 0
  fi
  case "$(uname -m 2>/dev/null)" in
    arm64) printf darwin-arm64 ;;
    x86_64) printf darwin-x64 ;;
  esac
}

# read_pin <program>: the one reader of the downloads list. This chip's line for the program goes into PIN_VERSION, PIN_HASH and
# PIN_FILE only when the list has exactly one such line, of five fields, whose version is three dot-separated numbers, whose SHA-256
# is exactly 64 lowercase hex characters and whose file name is the publisher's for that version and chip; else it fails and nothing
# is fetched; the chip it read stays in PIN_CHIP (empty when it can't be told). The first time it reads a list MORDECAI_DOWNLOADS names, one Terminal line says so (once per run).
read_pin() {
  local chip found want p v c h f extra
  PIN_VERSION="" PIN_HASH="" PIN_FILE="" PIN_CHIP=""
  [ -n "${MORDECAI_DOWNLOADS:-}" ] && [ -z "$DOWNLOADS_ANNOUNCED" ] && DOWNLOADS_LINE="Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own." && printf '\n%s\n' "$DOWNLOADS_LINE" && DOWNLOADS_ANNOUNCED=yes
  chip="$(mac_chip)"
  PIN_CHIP="$chip"
  [ -n "$chip" ] && [ -f "$DOWNLOADS" ] || return 1
  found="$(awk -v p="$1" -v c="$chip" '$1 !~ /^#/ && $1 == p && $3 == c' "$DOWNLOADS" 2>/dev/null)" || return 1
  [ -n "$found" ] && [ "$(printf '%s\n' "$found" | wc -l | tr -d ' ')" = 1 ] || return 1
  read -r p v c h f extra <<< "$found"
  [ -n "$f" ] && [ -z "$extra" ] || return 1
  case "$1" in
    git-credential-manager) want="gcm-osx-${chip#darwin-}-$v.tar.gz" ;;
    node) want="node-v$v-$chip.tar.gz" ;;
    *) return 1 ;;
  esac
  [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && [[ "$h" =~ ^[0-9a-f]{64}$ ]] && [ "$f" = "$want" ] || return 1
  PIN_VERSION="$v" PIN_HASH="$h" PIN_FILE="$f"
}

# fetch_pinned <program> <unpack folder> <version switch> <words> <mark> <folder> <download file> <redirect host> <most redirects>:
# the one way setup gets a pinned program into the setup folder (docs/adr/0021), with the pin read_pin read. It writes the mark (the
# version being fetched) first, so the uninstaller counts the setup folder as Mordecai's even if the run stops; downloads the listed
# file from the publisher's release (or copies it from MORDECAI_DOWNLOAD_DIR); checks it against the pinned SHA-256; unpacks it into a
# fresh unpack folder (Node.js's one top folder stripped); runs the program there with its version switch, whose first line, up to any "+",
# must be the pinned version (Node.js prints it as v<version>);
# and only then puts it in place of the folder and deletes the download. curl is /usr/bin/curl with -q first (no personal settings
# file) and the certificate and settings variables unset for the call: HTTPS only, a failed HTTP answer a failure, the connect wait
# and the low-speed limit, redirects HTTPS only, at most the most, ending at the redirect host. No certificate check is weakened.
# curl, shasum and tar work in the setup folder on bare file names, and what shasum and tar print is never shown. The result is 0
# (finished), or 1 with FETCH_STOP the kind of stop (download, unchecked, mismatch, unpack, wont-run); every stop removes the
# download and the unpack folder and keeps the mark. FETCH_CODE keeps curl's exit code when the download itself failed ("" otherwise),
# so the download stop can name a proxy (setup-check.mjs gcm-stop mac download <code>).
# Git Credential Manager's download that couldn't connect gets one more try (#383): retry-env curl <code> says whether this Mac's proxy
# would go a different way, and what to export for the rest of this run (use_retry_env); the same call then runs once more with -x and
# that proxy. The Node.js download never does (spec #377: it runs before setup's Node.js is known to work).
FETCH_STOP=""
FETCH_CODE=""
fetch_pinned() {
  local program="$1" unpack="$2" switch="$3" what="$4" mark="$5" folder="$6" download="$7" host="$8" most="$9"
  local url source checksum got said final retry exe="$program" strip="" shown="$PIN_VERSION"
  case "$program" in
    git-credential-manager) url="$GCM_RELEASES/v$PIN_VERSION/$PIN_FILE" source=GitHub checksum="the checksum GitHub lists for it" ;;
    # nodejs.org's tarball holds one top folder (the program is bin/node in it), and its version switch prints v<version>.
    node) url="$NODE_RELEASES/v$PIN_VERSION/$PIN_FILE" source=nodejs.org checksum="the checksum nodejs.org published" exe=bin/node strip=--strip-components=1 shown="v$PIN_VERSION" ;;
    *) FETCH_STOP=unchecked; return 1 ;;
  esac
  FETCH_STOP=""
  FETCH_CODE=""
  mkdir -p "$TOOLS" 2>/dev/null && printf '%s\n' "$PIN_VERSION" > "$TOOLS/$mark" || { FETCH_STOP=unpack; return 1; }
  rm -rf "${TOOLS:?}/${download:?}" "${TOOLS:?}/${unpack:?}"
  step "Downloading $what $PIN_VERSION from $source"
  if [ -n "${MORDECAI_DOWNLOAD_DIR:-}" ]; then
    cp "$MORDECAI_DOWNLOAD_DIR/$PIN_FILE" "$TOOLS/$download" 2>/dev/null || { rm -f "${TOOLS:?}/${download:?}"; FETCH_STOP=download; return 1; }
  else
    final="$(cd "$TOOLS" && /usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q --proto =https --fail --show-error --progress-bar --connect-timeout "$DOWNLOAD_CONNECT_WAIT" --speed-limit "$DOWNLOAD_LOW_SPEED" --speed-time "$DOWNLOAD_LOW_SPEED_TIME" -L --proto-redir =https --max-redirs "$most" -w '%{url_effective}' -o "$download" "$url")" || { FETCH_CODE=$?; final=""; }
    if [ -n "$FETCH_CODE" ] && [ "$program" = git-credential-manager ] && retry="$(node "$SETUP_CHECK" retry-env curl "$FETCH_CODE" 2>/dev/null)"; then
      use_retry_env "$retry"
      if [ -n "${HTTPS_PROXY:-}" ]; then
        FETCH_CODE=""
        final="$(cd "$TOOLS" && /usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q -x "$HTTPS_PROXY" --proto =https --fail --show-error --progress-bar --connect-timeout "$DOWNLOAD_CONNECT_WAIT" --speed-limit "$DOWNLOAD_LOW_SPEED" --speed-time "$DOWNLOAD_LOW_SPEED_TIME" -L --proto-redir =https --max-redirs "$most" -w '%{url_effective}' -o "$download" "$url")" || { FETCH_CODE=$?; final=""; }
      fi
    fi
    case "$final" in
      "$url" | "https://$host/"*) ;;
      *) rm -f "${TOOLS:?}/${download:?}"; FETCH_STOP=download; return 1 ;;
    esac
  fi
  [ -f "$TOOLS/$download" ] || { FETCH_STOP=download; return 1; }
  step "Checking the download against $checksum"
  got="$(cd "$TOOLS" && /usr/bin/shasum -a 256 "$download" 2>/dev/null | awk '{ print tolower($1) }')"
  if ! [[ "$got" =~ ^[0-9a-f]{64}$ ]]; then
    rm -f "${TOOLS:?}/${download:?}"
    FETCH_STOP=unchecked
    return 1
  fi
  [ "$got" = "$PIN_HASH" ] || { rm -f "${TOOLS:?}/${download:?}"; FETCH_STOP=mismatch; return 1; }
  step "Unpacking $what into the setup folder"
  (cd "$TOOLS" && mkdir "$unpack" && /usr/bin/tar -xzf "$download" -C "$unpack" $strip) >/dev/null 2>&1 ||
    { rm -rf "${TOOLS:?}/${download:?}" "${TOOLS:?}/${unpack:?}"; FETCH_STOP=unpack; return 1; }
  said="$("$TOOLS/$unpack/$exe" "$switch" 2>/dev/null | head -1)"
  said="${said%%+*}"
  if [ "$(printf '%s' "$said" | tr -d '[:space:]')" != "$shown" ]; then
    rm -rf "${TOOLS:?}/${download:?}" "${TOOLS:?}/${unpack:?}"
    FETCH_STOP=wont-run
    return 1
  fi
  rm -rf "${TOOLS:?}/${folder:?}" 2>/dev/null
  if [ -e "$TOOLS/$folder" ] || ! mv "$TOOLS/$unpack" "$TOOLS/$folder" 2>/dev/null; then
    rm -rf "${TOOLS:?}/${download:?}" "${TOOLS:?}/${unpack:?}"
    FETCH_STOP=unpack
    return 1
  fi
  rm -f "${TOOLS:?}/${download:?}"
  return 0
}

# gcm_own: setup's own Git Credential Manager, for a Mac that has none (spec #369 decision 3). It reads this chip's pin. The copy an
# earlier run put in the setup folder (gcm) is used, with one line and no question, when it runs and reports the pinned version; else
# setup asks (missing, or replace when that copy won't start or reports another version), downloads it with fetch_pinned, and uses
# it: gcm goes first on PATH for this run, so Microsoft's setup tool finds it by name, and setup's Git calls get its helper value
# (gcm_use_helper). It needs no administrator and writes no Git settings file. A pin it can't use gives the couldn't-check stop before
# any question; a Mac older than the macOS the pinned copy needs (setup-check.mjs gcm-macos, sw_vers's version) is told so before the
# question and any download; Cancel gives the missing stop; and each failure of the download gives its own stop (#376).
gcm_own() {
  local own="$TOOLS/gcm/git-credential-manager" cause=missing said ask helper old
  read_pin git-credential-manager || gcm_stop unchecked
  if [ -e "$own" ]; then
    said="$("$own" --version 2>/dev/null | head -1)"
    said="${said%%+*}"
    if [ "$(printf '%s' "$said" | tr -d '[:space:]')" = "$PIN_VERSION" ]; then cause=""; else cause=replace; fi
  fi
  if [ -n "$cause" ]; then
    if old="$(node "$SETUP_CHECK" gcm-macos "$(sw_vers -productVersion 2>/dev/null)" 2>/dev/null)" && [ -n "$old" ]; then stop "$old"; fi
    ask="$(node "$SETUP_CHECK" gcm-ask mac "$cause" 2>/dev/null)" || ask=""
    [ -n "$ask" ] || gcm_stop ""
    confirm "$ask

Setup can download Git Credential Manager $PIN_VERSION from its makers' release page on GitHub into the setup folder and use it for Mordecai setup only. That needs no administrator password and changes none of your Git settings." "Download" || gcm_stop missing
    fetch_pinned git-credential-manager gcm-unpack --version "Git Credential Manager" gcm-version gcm gcm-download.tar.gz "$GCM_REDIRECT_HOST" "$GCM_MOST_REDIRECTS" || gcm_stop "$FETCH_STOP" "$FETCH_CODE"
    printf '\n%s\n' "Git Credential Manager $PIN_VERSION is ready in the setup folder. Setup uses it for Mordecai setup only."
  else
    printf '\n%s\n' "Using Git Credential Manager $PIN_VERSION from the setup folder, where setup put it earlier."
  fi
  PATH="$TOOLS/gcm:$PATH"
  export PATH
  helper="$(node "$SETUP_CHECK" gcm-helper "$own" 2>/dev/null)" || helper=""
  [ -z "$helper" ] || gcm_use_helper "$helper"
}

# node_stop <kind>: the stop for a Node.js download that failed (fetch_pinned's FETCH_STOP: download, unchecked, mismatch, unpack, or wont-run
# for a Node.js that won't run or reports another version). Each sentence is the Windows setup's where the advice is the same; each
# passes stop its second word, as the sentence already says what to do. The mark stays, the download and the unpack folder are gone.
node_stop() {
  local words
  case "$1" in
    download) words="Couldn't download Node.js from nodejs.org. Check your internet connection and $(rerun_copy). If it stops here again, ask your IT admin whether nodejs.org is blocked, or ask them to install Node.js $NODE_FLOOR or newer (an LTS version) on this computer." ;;
    mismatch) words="The Node.js download didn't match the checksum nodejs.org published, so setup deleted it without running it. $(rerun_first) to download it once more. If it stops here again, something on your network changes downloads: ask your IT admin to install Node.js $NODE_FLOOR or newer (an LTS version) on this computer." ;;
    unchecked) words="Setup couldn't check the Node.js download against the checksum nodejs.org published, so it kept nothing and ran nothing. Ask your IT admin to install Node.js $NODE_FLOOR or newer (an LTS version) on this computer, then $(rerun_copy)." ;;
    unpack) words="Couldn't unpack Node.js into the setup folder. Close any other window that uses Mordecai setup, then $(rerun_copy). If it stops here again, ask your IT admin to install Node.js $NODE_FLOOR or newer (an LTS version) on this computer." ;;
    wont-run | *) words="Node.js was downloaded, but this Mac wouldn't run it from your home folder. Installing Node.js for everyone on this computer needs an administrator: ask your IT admin to install Node.js $NODE_FLOOR or newer (an LTS version), then $(rerun_copy)." ;;
  esac
  stop "$words" fresh
}

# node_use_own: setup's own Node.js, its bin folder first on PATH for this run only.
node_use_own() {
  PATH="$TOOLS/node/bin:$PATH"
  export PATH
}

# node_own: this Mac has no Node.js at or above the floor on PATH (NODE_MAJOR holds the older major, or nothing). In order: setup's own
# Node.js from an earlier run (the setup folder's node folder, when it runs and reports the floor or newer) is used, with one line and no
# question; else the chip and this chip's list line decide whether the question can be asked; then the question, whose download choice
# fetches Node.js into the setup folder with fetch_pinned (no administrator, nothing outside the setup folder). Its bin folder goes first
# on PATH for this run only. The page choice and Cancel end as they always did, with exit 0. When the chip or the pin can't be read,
# nothing is offered: the Terminal says why and today's dialog follows, word for word.
node_own() {
  local own="$TOOLS/node/bin/node" said version chip_line page choice question words
  if [ -x "$own" ]; then
    said="$("$own" --version 2>/dev/null | head -1 | tr -d '[:space:]')"
    if [[ "$said" =~ ^v([0-9]+)\.[0-9]+\.[0-9]+$ ]] && [ "${BASH_REMATCH[1]}" -ge "$NODE_FLOOR" ]; then
      printf '\n%s\n' "Using Node.js ${said#v} from the setup folder, where setup put it earlier."
      node_use_own
      return 0
    fi
  fi
  page="https://nodejs.org/en/download"
  if ! read_pin node; then
    if [ -z "$PIN_CHIP" ]; then chip_line="Setup couldn't tell which Node.js build fits this computer, so it can't offer to download Node.js."
    else chip_line="Setup couldn't check which Node.js build to download (its list of downloads is missing or damaged), so it can't offer to download Node.js."; fi
    printf '\n%s\n%s\n' "$chip_line" "If the download page's installer asks for an administrator's name and password and you don't have them, ask your IT admin to install Node.js $NODE_FLOOR or newer (an LTS version) on this computer."
    words="Mordecai needs Node.js, version $NODE_FLOOR or newer.

Click Open download page, download the LTS version for Mac and install it. Then $(rerun_copy)."
    printf '\n%s\n' "$words"
    if confirm "$words" "Open download page"; then
      open "$page"
    fi
    exit 0
  fi
  version="$PIN_VERSION"
  words="Mordecai needs Node.js, version $NODE_FLOOR or newer."
  [ -z "$NODE_MAJOR" ] || words="$words

This computer has Node.js $NODE_MAJOR, and Mordecai needs $NODE_FLOOR or newer."
  words="$words

Setup can download Node.js $version from nodejs.org into the setup folder and use it for Mordecai only. That needs no administrator and changes nothing else on this computer.

Or choose the download page, download the LTS version for Mac and install it. Its installer needs an administrator's name and password: if you don't have them, choose Download Node.js for Mordecai only instead. Then $(rerun_copy)."
  question="$words"
  # The announced line (the reader printed it in the Terminal) leads the dialog when MORDECAI_DOWNLOADS names the list.
  [ -z "$DOWNLOADS_LINE" ] || question="$DOWNLOADS_LINE

$words"
  printf '\n%s\n' "$words"
  choice="$(choose "$question" "Download Node.js for Mordecai only" "Open the download page")" || exit 0
  if [ "$choice" != "Download Node.js for Mordecai only" ]; then
    open "$page"
    exit 0
  fi
  fetch_pinned node node-unpack --version "Node.js" node-version node node-download.tar.gz nodejs.org 0 || node_stop "$FETCH_STOP"
  printf '\n%s\n' "Node.js $version is ready in the setup folder. Setup uses it for Mordecai only."
  node_use_own
}

# Every npm install and npm ci goes through npm_call (tests/lint/installer-network.mjs holds the installer to it): npm_call <tool|app>
# <npm's arguments>, tool for Microsoft's setup tool ($CLI_PACKAGE), app for the parts the app is built from. npm runs first exactly as
# written, its output on the Terminal window. When it fails, setup-check.mjs npm-log reads npm's debug log of the call for the cause
# (npm names each log by the time it started, so the time is noted first, in milliseconds as on Windows; whole seconds from date
# only if node can't say). A certificate Node.js doesn't trust (a company network that checks secure connections), a connection that
# failed, or a proxy that refused gets one more try when retry-env npm <cause> says one applies: it says what to export for the rest of
# this run (the proxy this Mac is set to use, in both letter cases, the addresses to leave out of it, NODE_USE_ENV_PROXY, NODE_OPTIONS
# with the trust option, so Node.js trusts the certificates this Mac trusts, as the browser does) and the lines to show
# (use_retry_env). When no such retry applies, setup says so (setup-check.mjs npm-rerun-line) and runs the same call once more (#333,
# spec #329). Either way that one more run is the call with its error stream through tee to npm-error.txt in the setup folder and on
# to the window as it comes, so the stop can say what npm reported. Never a third run. Nothing is set outside this run. When the call
# still fails, NPM_STOP holds the stop's whole words (setup-check.mjs npm-stop mac: the paragraphs a blank line apart; one fixed
# sentence when the Module can't run). The exit code is npm's. npm_call deletes npm-error.txt only when the call finished: on a failure
# the file stays for the one failure exit (stop, below, after the stop is made; package 17 reads it first, #385).
NPM_STOP=""
npm_call() {
  local kind="$1" since status cause retry="" folder what
  shift
  NPM_STOP=""
  rm -f "$NPM_ERRORS"
  since="$(node -e 'process.stdout.write(String(Date.now()))' 2>/dev/null)" || since="$(date +%s)000"
  npm "$@"
  status=$?
  if [ "$status" -ne 0 ]; then
    cause="$(node "$SETUP_CHECK" npm-log "$since" "$1" "$TOOLS" 2>/dev/null)"
    case "$cause" in
      certificate | network | proxy-refused) retry="$(node "$SETUP_CHECK" retry-env npm "$cause" 2>/dev/null)" || retry="" ;;
    esac
    if [ -n "$retry" ]; then use_retry_env "$retry"; else node "$SETUP_CHECK" npm-rerun-line 2>/dev/null; fi
    { npm "$@" 2>&1 1>&3 3>&- | tee "$NPM_ERRORS" >&2; status=${PIPESTATUS[0]}; } 3>&1
  fi
  if [ "$status" -ne 0 ]; then
    if [ "$kind" = tool ]; then
      folder="$TOOLS"
      what="Microsoft's setup tool ($CLI_PACKAGE)"
    else
      folder="$APP_DIR"
      what="the parts the app is built from"
    fi
    NPM_STOP="$(node "$SETUP_CHECK" npm-stop mac "$kind" "$TOOLS" "$CLI_PACKAGE" "$folder" "${MORDECAI_ENTRY:-}" 2>/dev/null)"
    [ -n "$NPM_STOP" ] || NPM_STOP="Couldn't install $what. The lines starting with \"npm error\" in the Terminal window say what went wrong."
  fi
  [ "$status" -ne 0 ] || rm -f "$NPM_ERRORS"
  return "$status"
}

# save_to_git "message": git add -A and, when something changed, git commit. A failed add or commit stops here, in plain
# words with the first line git said (which names the file it couldn't write, as with a leftover .git/index.lock):
# nothing goes on to the upload or the publish.
save_to_git() {
  local out said
  if out="$(git add -A 2>&1)"; then
    [ -z "$out" ] || printf '%s\n' "$out"   # git's warnings
    git diff --cached --quiet && return 0
    out="$(git commit -q --no-verify -m "$1" 2>&1)" && return 0
  fi
  printf '%s\n' "$out"
  # The line Git names the cause on starts with error: or fatal:; a warning (CRLF, say) can come before it.
  said="$(printf '%s\n' "$out" | awk '/^(error|fatal):/ { print; exit }')"
  [ -n "$said" ] || said="$(printf '%s\n' "$out" | awk 'NF { print; exit }')"
  stop "Couldn't save your copy. Close any other program that has the Mordecai folder open.${said:+ Git said: $said}"
}

# ---- 1. Welcome ----

if [ "$UPDATE" = yes ]; then
  confirm "Publish Mordecai${APP_VERSION:+ $APP_VERSION}?

Everyone in your organization who uses Mordecai gets this version the next time they open it. It takes a few minutes." "Update" || cancelled
else
confirm "This sets up your own copy of Mordecai in your organization's Microsoft 365. It takes about 15 minutes.

Before you start, your IT admin needs to have:
  - turned on Copilot Managed Runtime for your organization
  - allowed the Microsoft connectors Mordecai uses: OneDrive for Business, Excel Online (Business), Microsoft Forms, Office 365 Outlook, SharePoint and Office 365 Users${GESTALT_LINE}

You need your Microsoft 365 work or school account. A browser opens when it's time to sign in." "Start" || cancelled
fi

# ---- 2. Tools: Git and Node.js ----

step "Checking for Git"
# Git on a Mac comes from Apple's command line tools. What Git prints when it won't run, and what Apple's install request prints when it
# fails, are kept (never sent to /dev/null: tests/lint/installer.mjs holds it), so a stop can say why, in the tool's own first line.
if ! GIT_SAID="$(git --version 2>&1)"; then
  # Xcode's licence was never accepted: Git refuses to run, and an install request would open a window whose install can't clear it,
  # so the licence is checked first and Apple is not asked. Apple prints "license" and "licence" in different releases.
  if printf '%s\n' "$GIT_SAID" | grep -qi 'xcode' && printf '%s\n' "$GIT_SAID" | grep -Eqi 'licen[cs]e'; then
    stop "Git won't run because Xcode's licence on this computer hasn't been accepted. Accepting it needs an administrator: if you are one, open Xcode once and click Agree; if not, ask your IT admin to accept it. Then $(rerun_copy).$(tool_said "Git said" "$GIT_SAID")" fresh
  fi
  if ! APPLE_SAID="$(xcode-select --install 2>&1)"; then
    stop "Git doesn't run on this computer, and Apple's tool for installing its command line tools said it couldn't. Ask your IT admin to install or repair Apple's command line tools (they include Git), then $(rerun_copy).$(tool_said "Apple said" "$APPLE_SAID")" fresh
  fi
  TOOLS_WORDS="Your Mac needs Apple's command line tools, which include Git. A window to install them should be open now; click Install there. If Apple's window says it can't install them, close it and ask your IT admin to install them.

When it finishes, $(rerun_copy)."
  printf '\n%s\n' "$TOOLS_WORDS"
  info "$TOOLS_WORDS"
  exit 0
fi

step "Checking for Node.js"
NODE_MAJOR="$(node --version 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/')"
if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt "$NODE_FLOOR" ]; then node_own; fi

# Git Credential Manager, checked the setup tool's way (gcm_state; spec #369): the tool won't register the app without it. Nothing is
# shown when it is ready, and a check that couldn't run goes on as today. Found but not set up: setup's own Git calls use the program
# found, for this run only (gcm_use_helper). One that won't start stops here, before the setup tool and the sign-in: setup never works
# around it and downloads nothing. Missing: setup's own copy in the setup folder, after a question (gcm_own).
gcm_state
case "$GCM_KIND" in
  not-set-up)
    printf '\n%s\n' "Git Credential Manager is on this Mac, but Git isn't set to use it, so setup has Git use it for Mordecai setup only."
    gcm_use_helper "$GCM_HELPER"
    gcm_state
    ;;
  wont-start) gcm_stop wont-start ;;
  missing)
    gcm_own
    gcm_state
    ;;
esac

# This computer already published Mordecai (setup-check.mjs earlier-publish; spec #344, #347): a run about to register, where the setup
# folder records an earlier publish, asks first, before the setup tool is fetched, so stopping changes nothing here or in Microsoft 365.
# The Module gives each answer as "<act><tab><answer>" a line each (its earlierPublishAct: put-back, stop or go-on), a blank line, then
# the text; the choice list shows the answers and this script acts on the chosen line's act, so the rule stays in the Module: go-on goes
# on, and stop or Cancel stops. With put-back (#348: this folder's own ms.config.json is in its Git history) that answer puts the file
# back (setup-check.mjs put-back), and the run reads the update rule again and goes on as an update. No question, or a check that
# couldn't run, goes on as today.
# SECOND_APP: the Manager chose to make a second app, so the new computer's list below is never read (#351).
SECOND_APP=no
if EARLIER="$(node "$SETUP_CHECK" earlier-publish "$TOOLS" "$APP_DIR" "$ORIGINAL_APP_ID" mac 2>/dev/null)" && [ -n "$EARLIER" ]; then
  TAB="$(printf '\t')"
  EARLIER_ACTS=()
  EARLIER_ANSWERS=()
  while IFS= read -r EARLIER_LINE; do
    [ -n "$EARLIER_LINE" ] || break
    EARLIER_ACTS+=("${EARLIER_LINE%%$TAB*}")
    EARLIER_ANSWERS+=("${EARLIER_LINE#*$TAB}")
  done <<EOF_EARLIER
$EARLIER
EOF_EARLIER
  if [ "${#EARLIER_ANSWERS[@]}" -gt 1 ]; then
    EARLIER_TEXT="$(printf '%s\n' "$EARLIER" | awk 'after { print; next } /^$/ { after = 1 }')"
    EARLIER_CHOSEN="$(choose "$EARLIER_TEXT" "${EARLIER_ANSWERS[@]}")" || cancelled
    EARLIER_ACT=stop
    EARLIER_AT=0
    while [ "$EARLIER_AT" -lt "${#EARLIER_ANSWERS[@]}" ]; do
      if [ "${EARLIER_ANSWERS[$EARLIER_AT]}" = "$EARLIER_CHOSEN" ]; then EARLIER_ACT="${EARLIER_ACTS[$EARLIER_AT]}"; break; fi
      EARLIER_AT=$((EARLIER_AT + 1))
    done
    case "$EARLIER_ACT" in
      put-back)
        # Node.js ran the question a moment ago, so put-back prints its own stop; the fallback is only for a run that printed nothing.
        PUT_BACK="$(node "$SETUP_CHECK" put-back "$APP_DIR" "$ORIGINAL_APP_ID")" || stop "${PUT_BACK:-Setup couldn't put back this folder's own ms.config.json.}"
        printf '%s\n' "$PUT_BACK"
        update_rule
        ;;
      go-on) SECOND_APP=yes ;;
      *) cancelled ;;
    esac
  fi
fi

step "Getting Microsoft's setup tool"
# The tool already in the setup folder must be the one this version needs, with every part it uses at the versions in
# scripts/install/cli/package-lock.json (all old enough for a company package feed): a different one (an earlier Mordecai
# installed the tool under Microsoft's earlier name, or other versions of its parts) is removed, the lock is copied in and
# npm ci installs exactly that. MORDECAI_CLI_PACKAGE names another tool, installed as it is without the lock.
if [ -n "${MORDECAI_CLI_PACKAGE:-}" ]; then
  node "$SETUP_CHECK" tool "$TOOLS" "$CLI_PACKAGE"
else
  node "$SETUP_CHECK" tool "$TOOLS" "$CLI_PACKAGE" "$APP_DIR/scripts/install/cli"
fi
TOOL_CHECK=$?
# With the lock handed over, a tool that asks for the unlocked install (1) is a check that failed to run: stop, never install the
# tool's newest parts without the lock.
[ "$TOOL_CHECK" -ne 1 ] || [ -n "${MORDECAI_CLI_PACKAGE:-}" ] || TOOL_CHECK=4
case "$TOOL_CHECK" in
  0) ;;
  1)
    mkdir -p "$TOOLS" || stop "Couldn't create the folder $TOOLS."
    npm_call tool install --prefix "$TOOLS" "$CLI_PACKAGE" --no-fund --no-audit || stop "$NPM_STOP"
    ;;
  2) stop "Couldn't replace Microsoft's setup tool in $TOOLS. Close any other window that uses it, then $(rerun_words)." ;;
  3) npm_call tool ci --prefix "$TOOLS" --no-fund --no-audit --ignore-scripts || stop "$NPM_STOP" ;;
  *) stop "This copy of Mordecai can't install Microsoft's setup tool: the list of the tool's parts in scripts/install/cli is missing or was changed. The Terminal window says what is wrong.

Run the Terminal line in INSTALL.md (The quickest way) again to get the newest Mordecai." fresh ;;
esac
ms_with_retry --version || ms_stop "Microsoft's setup tool didn't start." ""
# An explicit answer is remembered as soon as it is decided, so a run that stops later (sign-in, a blocked required connector,
# a cancel) and is run again still tries Copilot Studio. The default answer is written once the connectors are done.
if [ -n "$(printf '%s' "${MORDECAI_GESTALT:-}" | tr -d '[:space:]')" ]; then
  mkdir -p "$TOOLS" && printf '%s\n' "$WANT_GESTALT" > "$TOOLS/gestalt"
fi

# ---- 3. Sign in ----

step "Signing in to Microsoft 365"
# Microsoft's cmr-cli 1.1.0 answers "auth status" with exit code 0 whether or not anyone is signed in, and says which
# in its --json text (setup-check.mjs auth reads it). A tool that exits 1 when signed out still counts as signed out.
SIGNED_OUT=no
AUTH_TEXT="$(ms_read auth status --json)" || SIGNED_OUT=yes
if [ "$SIGNED_OUT" = no ]; then
  printf '%s\n' "$AUTH_TEXT" | node "$SETUP_CHECK" auth
  [ $? -ne 1 ] || SIGNED_OUT=yes
fi
# sign_in: the words before the browser opens, then the tool's own sign-in, and what the tool says afterwards. A failed one stops with
# the sign-in stop.
sign_in() {
  info "Next, a browser opens. Sign in with your Microsoft 365 work or school account, and leave the browser tab open until it says \"You can close this window now\". Then come back here."
  ms_with_retry auth login || sign_in_stop
  AUTH_TEXT="$(ms_read auth status --json)"
}
if [ "$SIGNED_OUT" = yes ]; then
  sign_in
elif [ ! -f ms.config.json ] || grep -q "$ORIGINAL_APP_ID" ms.config.json; then
  # The tool already holds an account this run didn't sign in, and this copy isn't registered as the Manager's own yet (the test
  # registering uses below): setup shows the account before registering with it, so a wrong one can be changed here (spec #354). An
  # update and a rerun after registering never ask. setup-check.mjs account: 0 prints the name, 3 is several accounts with none
  # chosen, and anything else is an account setup can't name. The words are setup-check.mjs account-words: the question's paragraphs
  # one a line, an empty line, then its options one a line. When the Module can't say them, nothing is asked, as before.
  HELD_ACCOUNT="$(printf '%s\n' "$AUTH_TEXT" | node "$SETUP_CHECK" account 2>/dev/null)"
  case $? in 0) ACCOUNT_KIND=named ;; 3) ACCOUNT_KIND=several ;; *) ACCOUNT_KIND=unnamed ;; esac
  ACCOUNT_WORDS="$(node "$SETUP_CHECK" account-words "$ACCOUNT_KIND" "$HELD_ACCOUNT" 2>/dev/null)" || ACCOUNT_WORDS=""
  QUESTION="${ACCOUNT_WORDS%%$NL$NL*}"
  QUESTION="${QUESTION//$NL/$NL$NL}"
  OPTIONS=""
  case "$ACCOUNT_WORDS" in *"$NL$NL"*) OPTIONS="${ACCOUNT_WORDS#*$NL$NL}" ;; esac
  FIRST_OPTION="${OPTIONS%%$NL*}"
  OTHER_OPTION="${OPTIONS#*$NL}"
  OTHER_OPTION="${OTHER_OPTION%%$NL*}"
  USE_OTHER=no
  if [ -z "$QUESTION" ]; then
    :
  elif [ "$ACCOUNT_KIND" = several ]; then
    # Several accounts and none chosen: every call that needs a token fails, so the only way on is to sign them out (Cancel cancels).
    confirm "$QUESTION" "Sign in again" || cancelled
    USE_OTHER=yes
  elif [ -n "$FIRST_OPTION" ] && [ -n "$OTHER_OPTION" ] && [ "$FIRST_OPTION" != "$OTHER_OPTION" ]; then
    # The list's first option is the default: going on with the account the tool holds.
    CHOICE="$(choose "$QUESTION" "$FIRST_OPTION" "$OTHER_OPTION")" || cancelled
    [ "$CHOICE" != "$OTHER_OPTION" ] || USE_OTHER=yes
  fi
  if [ "$USE_OTHER" = yes ]; then
    # The tool signs out every account it holds (it takes no account): then the new sign-in is the one it uses. A sign-out that failed
    # says so in the Terminal window and goes on, because the tool makes a new sign-in the active account.
    step "Signing every account out of Microsoft's setup tool"
    if ! ms_with_retry auth logout; then
      LOGOUT_FAILED="$(node "$SETUP_CHECK" account-words logout-failed 2>/dev/null)" || LOGOUT_FAILED=""
      [ -z "$LOGOUT_FAILED" ] || printf '%s\n' "${LOGOUT_FAILED%%$NL*}"
    fi
    sign_in
  fi
fi
# The account the words before the upload name, so Git's own sign-in uses the same one: the account the tool reports as active
# (setup-check.mjs account; read once more after a sign-in). Empty when it names none, and the words say which account to use.
ACCOUNT="$(printf '%s\n' "$AUTH_TEXT" | node "$SETUP_CHECK" account 2>/dev/null)" || ACCOUNT=""

# ---- 4. Register the app as yours ----

if [ -f ms.config.json ] && grep -q "$ORIGINAL_APP_ID" ms.config.json; then
  rm ms.config.json   # the original author's registration; registering below writes this copy's own
fi

if [ ! -d .git ]; then
  step "Preparing this folder"
  if ! git init -q -b main; then
    # A Git before 2.28 refuses -b: then the stop names the version found and the one Mordecai needs (setup-check.mjs git-floor).
    # Anything else, a failure of that check included, keeps the plain words. That stop already ends with how to run setup again
    # (the entry's phrase, from the Module), so it takes no second re-run line (stop's second argument).
    TOO_OLD="$(git --version 2>/dev/null | node "$SETUP_CHECK" git-floor mac "${MORDECAI_ENTRY:-}" "$(shown_folder)" 2>/dev/null)" || TOO_OLD=""
    [ -z "$TOO_OLD" ] || stop "$TOO_OLD" fresh
    stop "Couldn't prepare this folder with Git."
  fi
fi
# Setup's commits need a name: a folder whose Git settings have none gets setup's own (this folder's settings, never the computer's).
set_git_identity() {
  if [ -z "$(git config user.email)" ]; then
    git config user.name "Mordecai setup"
    git config user.email "mordecai-setup@users.noreply.localhost"
  fi
}
set_git_identity
save_to_git "Mordecai as downloaded"

if [ ! -f ms.config.json ]; then
  NAME="$(ask "What should the app be called? People see this name when they open it." "Mordecai")" || cancelled
  [ -n "$NAME" ] || NAME="Mordecai"
  ENV_ID="$(ask "Did your IT admin give you an environment ID for Mordecai? Paste it here.

If not, leave this empty: Mordecai goes in your own developer environment." "")" || cancelled
  ENV_ID="$(printf '%s' "$ENV_ID" | tr -d '[:space:]')"

  # A new computer, or a second publisher (spec #344, #351): with no earlier publish recorded (and not after Make a second app), setup
  # asks Microsoft which apps this account can update in that environment, before it registers. The Module reads the list and words
  # everything (setup-check.mjs app-list, download-words, download-stop, adopt); this script shows it and acts on the chosen answer's
  # position in the list the Module returned. A failed or slow list is one line and registering goes on; no app asks nothing; the first
  # answer registers as today, and Cancel ends the run. On a pick: the words before the download (the Terminal window and a dialog), the
  # download into an empty folder in the temporary folder, then adopt, which lays this release over the download and writes its
  # ms.config.json last. The rest of the run is then an update (UPDATE) of that app. Setup's own Git Credential Manager, when it put one
  # in the setup folder (gcm_use_helper), reaches the download the way it reaches app init: every setup tool call inherits it.
  if [ "$SECOND_APP" = no ]; then
    if [ -n "$ENV_ID" ]; then
      LISTED="$(ms_read app list --json --permission edit --environment-id "$ENV_ID")"
    else
      LISTED="$(ms_read app list --json --permission edit)"
    fi
    case $? in
      3) [ -z "$LISTED" ] || printf '\n%s\n' "$LISTED" ;;
      0)
        # The Module's answer: the answers a line each, a blank line, "<app id> <name>" a line for each app (by the position of its answer
        # after the first), a blank line, then the question's text.
        LIST_ANSWERS=()
        LIST_APPS=()
        LIST_PART=answers
        LIST_TEXT=""
        while IFS= read -r LIST_LINE; do
          case "$LIST_PART" in
            answers) if [ -n "$LIST_LINE" ]; then LIST_ANSWERS+=("$LIST_LINE"); else LIST_PART=apps; fi ;;
            apps) if [ -n "$LIST_LINE" ]; then LIST_APPS+=("$LIST_LINE"); else LIST_PART=text; fi ;;
            *) LIST_TEXT="${LIST_TEXT:+$LIST_TEXT$NL}$LIST_LINE" ;;
          esac
        done <<EOF_LISTED
$LISTED
EOF_LISTED
        if [ -n "$LIST_TEXT" ] && [ "${#LIST_APPS[@]}" -gt 0 ] && [ "${#LIST_ANSWERS[@]}" -eq $((${#LIST_APPS[@]} + 1)) ]; then
          LIST_CHOSEN="$(choose "$LIST_TEXT" "${LIST_ANSWERS[@]}")" || cancelled
          # The chosen answer's position: the first answer (Make a new app) picks nothing; answer n picks the app on line n - 1.
          PICKED=""
          LIST_AT=1
          while [ "$LIST_AT" -lt "${#LIST_ANSWERS[@]}" ]; do
            if [ "${LIST_ANSWERS[$LIST_AT]}" = "$LIST_CHOSEN" ]; then PICKED="${LIST_APPS[$((LIST_AT - 1))]}"; break; fi
            LIST_AT=$((LIST_AT + 1))
          done
          if [ -n "$PICKED" ]; then
            PICKED_ID="${PICKED%% *}"
            PICKED_NAME="${PICKED#* }"
            if WORDS_BEFORE="$(node "$SETUP_CHECK" download-words mac "$PICKED_NAME" "${ACCOUNT:-}" 2>/dev/null)" && [ -n "$WORDS_BEFORE" ]; then
              printf '\n%s\n' "$WORDS_BEFORE"
              info "$WORDS_BEFORE"
            fi
            step "Downloading $PICKED_NAME from Microsoft"
            DOWNLOAD="$(mktemp -d "${TMPDIR:-/tmp}/mordecai-download-XXXXXX")" || stop "Couldn't download $PICKED_NAME from Microsoft."
            if [ -n "$ENV_ID" ]; then
              ms_with_retry app clone --app "$PICKED_ID" --environment-id "$ENV_ID" "$DOWNLOAD"
            else
              ms_with_retry app clone --app "$PICKED_ID" "$DOWNLOAD"
            fi
            if [ $? -ne 0 ]; then
              # The Module's stop, with "Microsoft said:" and the tool's line; it removes the download folder.
              DOWNLOAD_STOP="$(node "$SETUP_CHECK" download-stop mac "$PICKED_NAME" "$DOWNLOAD" 2>/dev/null < "$MS_ERRORS")" || DOWNLOAD_STOP=""
              rm -rf "$DOWNLOAD"
              [ -z "$DOWNLOAD_STOP" ] || stop "$DOWNLOAD_STOP" fresh
              # Only when Node.js printed nothing: the Module's first sentence, and this route's re-run line (as on both Windows routes).
              stop "Couldn't download $PICKED_NAME from Microsoft.$(ms_said)"
            fi
            # Exit 0: adopted. Exit 3: the Module's stop (not a copy of Mordecai, or a file it couldn't write). The download folder goes either way.
            ADOPT_STOP="$(node "$SETUP_CHECK" adopt mac "$DOWNLOAD" "$APP_DIR" "$PICKED_NAME")"
            ADOPT_CODE=$?
            rm -rf "$DOWNLOAD"
            [ "$ADOPT_CODE" -ne 3 ] || [ -z "$ADOPT_STOP" ] || stop "$ADOPT_STOP" fresh
            [ "$ADOPT_CODE" -eq 0 ] || stop "Setup couldn't put $PICKED_NAME's files into this folder."
            # The download's Git history came without this folder's Git settings: setup's commits still need a name.
            set_git_identity
            UPDATE=yes
          fi
        fi
        ;;
    esac
  fi

  if [ "$UPDATE" != yes ]; then
    step "Registering $NAME in your Microsoft 365"
    if [ -n "$ENV_ID" ]; then
      ms_with_retry app init --display-name "$NAME" --repo native --environment-id "$ENV_ID" || register_stop with-id
    else
      ms_with_retry app init --display-name "$NAME" --repo native || register_stop no-id
    fi
  fi
fi

# ---- 5. Connectors ----

# The connectors this copy already holds when the run begins, by the loop's own test and read before it adds any: an update connects one
# of them once more when an action Mordecai calls is still left out of it (below).
HELD=()
MISSING=()
for c in "${CONNECTORS[@]}"; do
  if grep -Eq "\"(shared_)?$c\"" ms.config.json 2>/dev/null; then HELD+=("$c"); else MISSING+=("$c"); fi
done
# Last, so a refusal never holds back a required connector. A connection a copy already has is never removed.
if grep -Eq "\"(shared_)?$GESTALT_CONNECTOR\"" ms.config.json 2>/dev/null; then
  HELD+=("$GESTALT_CONNECTOR")
elif [ "$WANT_GESTALT" = yes ]; then
  MISSING+=("$GESTALT_CONNECTOR")
fi
GESTALT_OFF=no
GESTALT_SAID=""
if [ "${#MISSING[@]}" -gt 0 ]; then
  if [ "${#MISSING[@]}" -gt 1 ]; then CONNECTING="${#MISSING[@]} Microsoft services, one at a time"
  elif [ "${MISSING[0]}" = "$GESTALT_CONNECTOR" ]; then CONNECTING="Microsoft Copilot Studio"
  else CONNECTING="1 Microsoft service"; fi
  info "Next, Mordecai connects to $CONNECTING.

For each one, the Terminal window asks which connection to use. Use the arrow keys and Return to choose a new connection (or your existing one, if it lists one). If a browser opens, sign in there."
  for c in "${MISSING[@]}"; do
    step "Connecting $c"
    if ! ms_with_retry app add data-source --connector "shared_$c" --as action; then
      if [ "$c" = "$GESTALT_CONNECTOR" ]; then
        # Optional: Microsoft's default allowed list leaves Copilot Studio out. Everything else works without it.
        GESTALT_OFF=yes
        GESTALT_SAID="$(ms_said)"
        printf "Ask Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio (your organization may not allow it). Mordecai works fully without it, so setup goes on.\n"
      else
        # The connector sentence, then the account sentence that names the account the app was registered with (account-tail, #359).
        ms_stop "Couldn't connect $c." "If the message says it's blocked by policy, ask your IT admin to allow that connector." "$(node "$SETUP_CHECK" account-tail connect "${ACCOUNT:-}" 2>/dev/null)"
      fi
    fi
  done
fi
# Remembered, so an update asks for the same: yes tries Copilot Studio again (once Microsoft allows it, it connects).
mkdir -p "$TOOLS" && printf '%s\n' "$WANT_GESTALT" > "$TOOLS/gestalt"
# An update connects a held connector once more when the connector code still lacks an action Mordecai calls (a data policy left it out),
# in case IT has allowed it since (setup-check.mjs actions-connectors names the connectors, actions-again and actions-again-failed say the
# words). Once per connector per run, with the call the loop above uses; a first install, and one run again after it stopped, never get
# here (UPDATE is no: the policy has not changed). Before each call the registration and the connector code are copied into the setup
# folder, so a failed call puts them back as they were before that call (not as downloaded: a connector this run just added stays) and
# goes on. The ids are read on file descriptor 4, so the setup tool keeps the Terminal window for its questions. Exit 1 with nothing
# printed is nothing to say; exit 2 starts nothing.
if [ "$UPDATE" = yes ] && [ "${#HELD[@]}" -gt 0 ]; then
  HOLES="$(node "$SETUP_CHECK" actions-connectors "$APP_DIR" "${HELD[@]}")"
  if [ "$?" -eq 1 ]; then
    while IFS= read -r again <&4; do
      [ -n "$again" ] || continue
      step "Connecting $again again"
      node "$SETUP_CHECK" actions-again "$again"
      SNAP="$TOOLS/before-again"
      SNAPPED=no
      rm -rf "$SNAP"
      mkdir -p "$SNAP" && cp -R ms.config.json generated "$SNAP/" && SNAPPED=yes
      if ! ms_with_retry app add data-source --connector "shared_$again" --as action; then
        if [ "$SNAPPED" = yes ]; then
          rm -rf generated
          cp -R "$SNAP/generated" generated
          cp "$SNAP/ms.config.json" ms.config.json
        fi
        node "$SETUP_CHECK" actions-again-failed "$again"
      fi
      rm -rf "$SNAP"
    done 4<<< "$HOLES"
  fi
fi

# Does the connector code still hold every action Mordecai calls? A data policy can leave single actions out of it while the tool exits 0
# (setup-check.mjs actions says the words; this script holds none of them). They show here and again in the closing message. Exit 1 with
# nothing printed (a crash of Node.js) has nothing to say; exit 2 is one line for this window only; a missing action never stops setup.
ACTIONS_SAID=""
ACTIONS_OUT="$(node "$SETUP_CHECK" actions "$APP_DIR")"
ACTIONS_EXIT=$?
if [ -n "$ACTIONS_OUT" ] && { [ "$ACTIONS_EXIT" -eq 1 ] || [ "$ACTIONS_EXIT" -eq 2 ]; }; then
  printf '%s\n' "$ACTIONS_OUT"
  [ "$ACTIONS_EXIT" -eq 1 ] && ACTIONS_SAID="$ACTIONS_OUT"
fi

# ---- 6. Build and publish ----

step "Building the app (a few minutes)"
# The connector code in generated must be written for the SDK in package.json. Code an earlier Mordecai
# connected imports the SDK under Microsoft's earlier name: setup-check converts it and says so here.
# Code for any other package can't be built, and running the installer again keeps that code, so the
# only way on is a fresh start.
node "$SETUP_CHECK" sdk "$APP_DIR"
SDK_CHECK=$?
[ "$SDK_CHECK" -ne 2 ] || stop "Couldn't change the connector code in $APP_DIR. Close any program that has files in the Mordecai folder open, then $(rerun_words)."
[ "$SDK_CHECK" -eq 0 ] || stop "This folder was set up by a different version of Microsoft's setup tool, so the app can't be built from it.

Delete this folder:
$APP_DIR
and the setup folder:
$TOOLS

Then run the Terminal line in INSTALL.md (The quickest way) again." fresh
npm_call app install --no-fund --no-audit || stop "$NPM_STOP"
npm run build || stop "The app didn't build. Please open an issue on Mordecai's GitHub page with the text in the Terminal window."

step "Saving your copy"
save_to_git "Set up Mordecai"
REMOTE="$(upload_remote)"
[ -n "$REMOTE" ] || stop "Microsoft didn't link a place to keep this app's code. Please open an issue on Mordecai's GitHub page with the text in the Terminal window."
# Git may ask for a sign-in of its own here, in Git Credential Manager's small window, which nothing before has mentioned. Said first:
# a dialog and the Terminal window on a first install, one line on an update (a sign-in Git saved may have expired since). The words
# are setup-check.mjs upload-words, one paragraph a line, the same on every route: one line in the Terminal, paragraphs in the dialog.
if [ "$UPDATE" = yes ]; then UPLOAD_KIND=update; else UPLOAD_KIND=first; fi
UPLOAD_WORDS="$(node "$SETUP_CHECK" upload-words "$UPLOAD_KIND" "the Terminal window" "$ACCOUNT")"
printf '%s\n' "${UPLOAD_WORDS//$NL/ }"
[ "$UPDATE" = yes ] || info "${UPLOAD_WORDS//$NL/$NL$NL}"
# One more upload when what Git said calls for it: first the network step (upload_through_proxy: Git couldn't connect or a proxy refused,
# and the Mac's proxy is a way the push didn't go; once it applied, never again), else setup-check.mjs git-retry, given the kinds already
# made (each once a run, never after the sign-in window was closed), which prints the kind, the seconds to wait first and the line to show.
RETRIED=""
THROUGH_PROXY=""
until git_call push -u "$REMOTE" HEAD; do
  if [ -z "$THROUGH_PROXY" ] && upload_through_proxy; then
    THROUGH_PROXY=yes
    continue
  fi
  RETRY="$(node "$SETUP_CHECK" git-retry "$RETRIED" < "$GIT_ERRORS" 2>/dev/null)" || RETRY=""
  if [ -z "$RETRY" ]; then
    UPLOAD_STOP="$(node "$SETUP_CHECK" upload-stop "$ACCOUNT" < "$GIT_ERRORS" 2>/dev/null)" || UPLOAD_STOP=""
    [ -n "$UPLOAD_STOP" ] || UPLOAD_STOP="Couldn't upload your copy to Microsoft."
    stop "$UPLOAD_STOP"
  fi
  RETRY_KIND="${RETRY%% *}"
  RETRY="${RETRY#* }"
  RETRY_WAIT="${RETRY%% *}"
  RETRY_SAYS="${RETRY#* }"
  RETRIED="${RETRIED:+$RETRIED }$RETRY_KIND"
  printf '%s\n' "$RETRY_SAYS"
  sleep "$RETRY_WAIT"
done

step "Publishing"
ms_with_retry app deploy || ms_stop "Publishing didn't finish." ""

URL="$(ms_read app play --no-browser | first_url)"

# ---- 7. Updates ----

xml() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

# What each part of the last step made, for the words a Manager reads (setup-check.mjs updates-words: made, denied, missing or failed;
# the weekly check also declined, or not-offered when it was never asked), and the one line macOS said for a part that failed.
FILES_STATE=made; FILES_SAID=""
DESKTOP_STATE=made
WEEKLY_STATE=not-offered; WEEKLY_SAID=""

# The first line of what a failed part printed (one line, never a newline inside it).
first_line() { printf '%s\n' "$1" | head -1; }

# The part states, one line a part, for setup-check.mjs updates-words. The Desktop is the only icon place on a Mac.
part_states() {
  printf 'files=%s\ndesktop=%s\nweekly=%s\n' "$FILES_STATE" "$DESKTOP_STATE" "$WEEKLY_STATE"
  [ -z "$FILES_SAID" ] || printf 'files.said=%s\n' "$FILES_SAID"
  [ -z "$WEEKLY_SAID" ] || printf 'weekly.said=%s\n' "$WEEKLY_SAID"
}

# updates_words <question|warning|closing>: the last step's words from the Module, left in UPDATES_TEXT. Returns 0 with the words, 1 when
# there are none (nothing failed) and 2 when the Module can't run (the caller then keeps to words that are true without it).
updates_words() {
  UPDATES_TEXT="$(part_states | node "$SETUP_CHECK" updates-words "$1" mac "$TOOLS" Terminal 2>/dev/null)"
  case $? in 0) return 0 ;; 1) UPDATES_TEXT=""; return 1 ;; *) UPDATES_TEXT=""; return 2 ;; esac
}

# Apple's download mark (the quarantine attribute) on a copy of Uninstall Mordecai: a browser and Archive Utility leave it on every file
# of an unzipped Mordecai.zip, a copy keeps it (and so does a copy over an older marked file), and Gatekeeper refuses to open a marked
# .command ("Apple could not verify ... is free of malware"). A copy with a mark loses it; a copy with none is left alone and nothing is
# printed. A failure is ignored: the icon is then as it was, and the next update tries again.
clear_download_mark() {
  xattr -p com.apple.quarantine "$1" >/dev/null 2>&1 && xattr -d com.apple.quarantine "$1" >/dev/null 2>&1
  return 0
}

# The setup folder's own files: what was downloaded and from where, and the two icons that live there. The Update icon fetches the newest
# downloader each time and hands off to it. An update runs from this icon, so setup writes it while it runs, and bash reads on in a
# running script at its old byte count: each Update icon is written to a hidden file beside it, made runnable and moved over it, so a
# running icon keeps the file it opened and finishes its own text (the installer lint's nineteenth rule). No MORDECAI_BRANCH in it: set,
# it would make every update download the branch instead of the newest release. The downloader reads the branch from the setup folder
# when it needs one. Its first fetch is today's line (the installer lint holds it); only a failed fetch runs the lines after it, which
# try once more through this Mac's proxy (#383). The Uninstall copy is the app's own uninstaller, so it still works after the app
# folder is gone; it runs from a temporary copy of itself, so it can remove the folder it's in.
write_setup_files() {
  mkdir -p "$TOOLS" || return 1
  # The version in this folder's versions.ts: exactly what was downloaded (a release's tag names the
  # same version), so the weekly check compares like with like.
  printf '%s\n' "$APP_VERSION" > "$TOOLS/installed-version" || return 1
  printf '%s\n' "$APP_DIR" > "$TOOLS/app-dir" || return 1
  printf '%s\n' "$REPO" > "$TOOLS/repo" || return 1
  printf '%s\n' "$BRANCH" > "$TOOLS/branch" || return 1
  local updater="$TOOLS/Update Mordecai.command"
  local next="$TOOLS/.Update Mordecai.next"
  {
    printf '#!/bin/bash\n# Downloads the newest Mordecai and publishes it. Made by the Mordecai installer.\n'
    printf 'export MORDECAI_DIR=%q MORDECAI_SETUP_DIR=%q MORDECAI_REPO=%q\n' "$APP_DIR" "$TOOLS" "$REPO"
    printf 'if script="$(curl -fsSL %q)"; then\n  /bin/bash -c "$script"\n' "https://raw.githubusercontent.com/$REPO/$BRANCH/scripts/install/get-mordecai.sh"
    printf 'else\n  code=$?\n  url=%q floor=%q\n' "https://raw.githubusercontent.com/$REPO/$BRANCH/scripts/install/get-mordecai.sh" "$NODE_FLOOR"
    # After a failed fetch only (#383): the app folder's setup Module, run with the setup folder's own Node.js when it runs and meets
    # the floor, else node on PATH, says whether this Mac's proxy would go a different way (retry-env curl <code> update-icon). Its
    # answer is applied as use_retry_env applies it (read, a case on the fixed names, export; never eval or source), the getter is
    # fetched once more with -x and that proxy, and it runs with the variables, which the installer, npm, the setup tool and Git
    # inherit. Otherwise the Module's stop for the fetch (curl-stop update-icon <code>), or today's words when there is no Node.js, no
    # Module, or a Module without the Update icon's stop call (curl-stop: an app folder from before #383, which may know retry-env
    # from #379 but not this; it would print its usage text).
    cat <<'ICON'
  node=""
  module="$MORDECAI_DIR/scripts/install/setup-check.mjs"
  own="$MORDECAI_SETUP_DIR/node/bin/node"
  if [ -x "$own" ]; then
    major="$("$own" --version 2>/dev/null)"
    major="${major#v}"
    major="${major%%.*}"
    case "$major" in
      '' | *[!0-9]*) ;;
      *) [ "$major" -lt "$floor" ] || node="$own" ;;
    esac
  fi
  [ -n "$node" ] || node="$(command -v node 2>/dev/null)"
  fetched=no
  said=""
  if [ -n "$node" ] && [ -f "$module" ] && grep -q 'curl-stop' "$module" 2>/dev/null; then
    if answer="$("$node" "$module" retry-env curl "$code" update-icon 2>/dev/null)"; then
      while IFS='=' read -r name value; do
        case "$name" in
          HTTPS_PROXY | https_proxy | HTTP_PROXY | http_proxy | NO_PROXY | no_proxy | NODE_USE_ENV_PROXY | NODE_OPTIONS) export "$name=$value" ;;
          '') ;;
          *) printf '%s%s\n' "$name" "${value:+=$value}" ;;
        esac
      done <<< "$answer"
      if [ -n "${HTTPS_PROXY:-}" ] && script="$(curl -fsSL -x "$HTTPS_PROXY" "$url")"; then
        fetched=yes
      else
        code=$?
      fi
    fi
    [ "$fetched" = yes ] || said="$("$node" "$module" curl-stop update-icon "$code" 2>/dev/null)" || said=""
  fi
  if [ "$fetched" = yes ]; then
    /bin/bash -c "$script"
  elif [ -n "$said" ]; then
    echo "$said"
  else
    echo "Couldn't download the Mordecai updater. Check your internet connection and try again."
  fi
ICON
    printf 'fi\n'
    printf 'echo\nread -r -p "Press Return to close this window. " _\n'
  } > "$next" && chmod +x "$next" && mv -f "$next" "$updater" || { rm -f "$next"; return 1; }
  local uninstaller="$TOOLS/Uninstall Mordecai.command"
  cp scripts/install/uninstall-mac.sh "$uninstaller" && chmod +x "$uninstaller" || return 1
  clear_download_mark "$uninstaller"
  return 0
}

# The Desktop copies, checked one by one. The Desktop missing is "missing". The Desktop there and either copy failing (the tool's exit
# status, or no runnable file there afterwards) is "denied": the copy tool gives one status for every cause, and a macOS privacy refusal
# passes an ordinary writable check. The Update icon is written as the setup folder's is (a hidden file, then moved into place), so a
# failure at the copy or at the move counts as the copy failing and leaves no hidden file; the two Uninstall Mordecai copies stay plain.
write_desktop_icons() {
  if [ ! -d "$HOME/Desktop" ]; then DESKTOP_STATE=missing; return 0; fi
  local updater="$TOOLS/Update Mordecai.command"
  local uninstaller="$TOOLS/Uninstall Mordecai.command"
  local desktop_next="$HOME/Desktop/.Update Mordecai.next"
  local made=yes
  if cp "$updater" "$desktop_next" 2>/dev/null && chmod +x "$desktop_next" 2>/dev/null && mv -f "$desktop_next" "$HOME/Desktop/Update Mordecai.command" 2>/dev/null; then :; else rm -f "$desktop_next" 2>/dev/null; made=no; fi
  [ -x "$HOME/Desktop/Update Mordecai.command" ] || made=no
  cp "$uninstaller" "$HOME/Desktop/Uninstall Mordecai.command" 2>/dev/null || made=no
  clear_download_mark "$HOME/Desktop/Uninstall Mordecai.command"
  [ -x "$HOME/Desktop/Uninstall Mordecai.command" ] || made=no
  [ "$made" = yes ] || DESKTOP_STATE=denied
  return 0
}

# The weekly check: the check script, then the launch agent (its label is per user already).
register_weekly() {
  cp scripts/install/check-update-mac.sh "$TOOLS/check-update.sh" || return 1
  local plist="$HOME/Library/LaunchAgents/com.mordecai.update-check.plist"
  mkdir -p "$(dirname "$plist")" || return 1
  cat > "$plist" <<EOF || return 1
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.mordecai.update-check</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$(printf '%s' "$TOOLS/check-update.sh" | xml)</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>MORDECAI_SETUP_DIR</key><string>$(printf '%s' "$TOOLS" | xml)</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>
</dict>
</plist>
EOF
  launchctl bootout "gui/$(id -u)/com.mordecai.update-check" >/dev/null 2>&1
  launchctl bootstrap "gui/$(id -u)" "$plist"
}

# Writes the Update and Uninstall Mordecai icons and, if wanted, the weekly check, each part on its own: a refusal in one never skips the
# next, and what each made is left in FILES_STATE, DESKTOP_STATE and WEEKLY_STATE. A problem here never undoes the publish.
setup_updates() {
  local said
  if said="$(write_setup_files 2>&1)"; then FILES_STATE=made; else FILES_STATE=failed; FILES_SAID="$(first_line "$said")"; return 0; fi
  write_desktop_icons

  if [ ! -f "$TOOLS/check-updates" ]; then
    # The question's last sentence says where Update Mordecai is from what was made (the Module; the setup folder if it can't run).
    local where
    updates_words question
    where="${UPDATES_TEXT:+ $UPDATES_TEXT}"
    if confirm "Check for new versions of Mordecai each week?

When there's a new version, a window asks whether to update. Nothing updates without your click.$where" "Check weekly"; then
      echo yes > "$TOOLS/check-updates"
    else
      echo no > "$TOOLS/check-updates"
      WEEKLY_STATE=declined
    fi
  fi
  [ "$(head -1 "$TOOLS/check-updates")" = yes ] || return 0

  if said="$(register_weekly 2>&1)"; then WEEKLY_STATE=made; else WEEKLY_STATE=failed; WEEKLY_SAID="$(first_line "$said")"; fi
  return 0
}

step "Setting up updates"
setup_updates
# What failed, in the Module's words. If an icon is missing the setup folder holds it, so setup opens that folder before the warning.
# If the Module can't run, the words are the ones that are true without it.
updates_words warning
case $? in
  0) UPDATES_WARNING="$UPDATES_TEXT" ;;
  1) UPDATES_WARNING="" ;;
  *)
    UPDATES_WARNING=""
    if [ "$FILES_STATE" != made ] || [ "$DESKTOP_STATE" != made ] || [ "$WEEKLY_STATE" = failed ] || [ "$WEEKLY_STATE" = denied ]; then
      UPDATES_WARNING="Mordecai is published, but the Update or Uninstall Mordecai icon or the weekly check couldn't be set up. You can update any time the way you installed."
    fi
    ;;
esac
if [ "$FILES_STATE" = made ] && [ "$DESKTOP_STATE" != made ]; then open "$TOOLS" >/dev/null 2>&1; fi
if [ -n "$UPDATES_WARNING" ]; then
  printf '\n%s\n' "$UPDATES_WARNING"
  info "$UPDATES_WARNING"
fi

# share_words <module command> <fixed words>...: the setup Module's words (setup-check.mjs share-closing, ...) for what this run did about
# sharing. Everything a Manager typed goes in on standard input as plain lines, never on the command line (an address may hold any
# character), and only fixed words and digits are arguments. Prints what the Module says, and fails when it can't answer, so the caller says
# only what is true without it. Runs under bash 3.2 by itself (the macOS job runs it with a hostile address).
share_words() {
  node "$SETUP_CHECK" "$@" 2>/dev/null
}

# ---- 8. Sharing ----

# Is sharing still open? The setup folder's 'share-later' setting, read the way 'gestalt' is: first line, trimmed at both ends, any letter
# case; 'yes' only (the 'yes' and line break that INSTALL.md's echo writes work). A first install always asks; an update asks only then.
# install-windows.ps1 and install-windows.mjs read it the same way.
SHARE_LATER_FILE="$TOOLS/share-later"
SHARE_LATER_ANSWER="$(head -1 "$SHARE_LATER_FILE" 2>/dev/null | tr '[:upper:]' '[:lower:]' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
ASKED_SHARE=no
if [ "$UPDATE" = no ] || [ "$SHARE_LATER_ANSWER" = yes ]; then ASKED_SHARE=yes; fi
SHARED_WITH=""
LINK_MADE=no
SHARE_FAILED=no

# share_stop <link|people> <addresses> <1|0>: the Module's stop for a refused share (setup-check.mjs share-stop <kind> mac), with the typed
# addresses and Microsoft's line on standard input as plain lines. Microsoft's line is passed only when the third word is 1 (the call
# failed), so a call that exited 0 and only printed on its error stream gets no "Microsoft said:" line. When the Module can't answer, words
# that need none, so a refusal is never silent.
share_stop() {
  local said=""
  if [ "$3" = 1 ]; then said="$(node "$SETUP_CHECK" error-line 2>/dev/null < "$MS_ERRORS")" || said=""; fi
  printf '%s\n%s\n' "$2" "$said" | share_words share-stop "$1" mac && return 0
  if [ "$1" = link ]; then printf "Microsoft didn't make a link for your whole organization. Mordecai is published and works for you."
  else printf "Sharing with %s didn't work, so these people were not added." "$2"; fi
  [ -z "$said" ] || printf '\n\nMicrosoft said: %s' "$said"
  printf '\n\nThe Terminal window shows the details.\n'
}

# mark_share_later: a refused share leaves sharing open. The setting reads yes (the bare word, no line break), so the next update asks again.
mark_share_later() {
  mkdir -p "$TOOLS" && printf 'yes' > "$SHARE_LATER_FILE"
}

# share_with_people: asks for the addresses and shares with them. A refused share writes the setting first, so a dialog closed on the stop
# loses nothing: the next update asks about sharing again. Sets SHARED_WITH when it worked and SHARE_FAILED when it was refused; an empty
# list does neither.
share_with_people() {
  local emails
  emails="$(ask "Type their work emails, separated by commas." "")" || emails=""
  emails="$(printf '%s' "$emails" | tr -d '[:space:]')"
  [ -n "$emails" ] || return 0
  step "Sharing with $emails"
  if ms_with_retry app share "$emails"; then
    SHARE_FAILED=no
    SHARED_WITH="$emails"
  else
    SHARE_FAILED=yes
    mark_share_later
    info "$(share_stop people "$emails" 1)"
  fi
}

if [ "$ASKED_SHARE" = yes ]; then
  WHO="$(choose "Mordecai is published. Who else should be able to open it?"$'\n\n'"Each person who opens it gets their own private Mordecai: their data stays in their own OneDrive." \
    "Just me for now" \
    "Specific people (I'll type their work emails)" \
    "Anyone in my organization who has the link")" || WHO="Just me for now"

  case "$WHO" in
    Specific*)
      share_with_people
      ;;
    Anyone*)
      step "Creating a link for your organization"
      OUT="$(ms_read app share link create)"
      LINK_STATUS=$?
      printf '%s\n' "$OUT"
      # A link counts as made only when the call exited 0 and printed an address that is not the app's own (the Module's share-link): the
      # exit code was read on the line right after the call, before the print above overwrote it.
      LINK="$(printf '%s\n%s\n' "$URL" "$OUT" | share_words share-link "$LINK_STATUS")" || LINK=""
      if [ -n "$LINK" ]; then
        URL="$LINK"
        LINK_MADE=yes
      else
        # Nobody is added yet: the setting first, then the stop and the offer in one dialog (Cancel declines).
        SHARE_FAILED=yes
        mark_share_later
        OFFER="$(share_words share-offer)" || OFFER="Share it with specific people instead?"$'\n'"Share with people"
        OFFER_QUESTION="$(printf '%s\n' "$OFFER" | sed -n 1p)"
        OFFER_BUTTON="$(printf '%s\n' "$OFFER" | sed -n 2p)"
        # Microsoft's line is said only when the call failed (exit code not 0): a call that exited 0 and printed no address says none.
        LINK_FAILED=0
        [ "$LINK_STATUS" = 0 ] || LINK_FAILED=1
        if confirm "$(share_stop link "" "$LINK_FAILED")"$'\n\n'"$OFFER_QUESTION" "$OFFER_BUTTON"; then share_with_people; fi
      fi
      ;;
  esac
  # The question is answered (Just me, a cancel and an empty list count): setup stops asking. A share that failed leaves it for the next update.
  [ "$SHARE_FAILED" = yes ] || rm -f "$SHARE_LATER_FILE"
fi
# Who can open the link, in the Module's words: the state is what the run did, said to the Module as facts (the Module's share-state).
SHARE_MADE=none; SHARE_PEOPLE=none; SHARE_REFUSED=ok; SHARE_WHEN=first
[ "$LINK_MADE" != yes ] || SHARE_MADE=made
[ -z "$SHARED_WITH" ] || SHARE_PEOPLE=people
[ "$SHARE_FAILED" != yes ] || SHARE_REFUSED=failed
[ "$UPDATE" != yes ] || SHARE_WHEN=update
SHARE_STATE="$(share_words share-state "$SHARE_MADE" "$SHARE_PEOPLE" "$SHARE_REFUSED" "$SHARE_WHEN")" || SHARE_STATE=""

# ---- 9. Done ----

[ -n "$URL" ] && printf '%s' "$URL" | pbcopy
step "Done"
printf 'Mordecai is published%s\n' "${URL:+ at $URL}"

if [ "$UPDATE" = yes ]; then
  DONE="Mordecai${APP_VERSION:+ $APP_VERSION} is published. Everyone who uses it gets this version the next time they open it."
else
  DONE="Mordecai is published."
fi
# Ask Gestalt needs the connector and an agent named in gestalt.config.json (read when the app is built): say which is still missing.
AGENT_NAMED=no
if [ "$WANT_GESTALT" = yes ] && node "$SETUP_CHECK" gestalt "$APP_DIR"; then AGENT_NAMED=yes; fi
if [ "$GESTALT_OFF" = yes ]; then
  MISSING_PART="allow that connector"
  [ "$AGENT_NAMED" = yes ] || MISSING_PART="allow that connector, and put your agent in gestalt.config.json in $APP_DIR"
  DONE="$DONE

Ask Gestalt is off: Microsoft didn't connect Microsoft Copilot Studio. Everything else in Mordecai works. Ask your IT admin to $MISSING_PART, then update Mordecai to turn Ask Gestalt on.$GESTALT_SAID"
elif [ "$WANT_GESTALT" = yes ] && [ "$AGENT_NAMED" = no ]; then
  DONE="$DONE

Microsoft Copilot Studio is connected. To turn on Ask Gestalt, put your agent in gestalt.config.json in $APP_DIR, then update Mordecai."
fi
if [ -n "$ACTIONS_SAID" ]; then
  DONE="$DONE

$ACTIONS_SAID"
fi
# The closing words from the Module (the update sentence, then the Uninstall sentence), already one paragraph with a line break after a
# path on its own line. If the Module can't run, only words that are true without it.
updates_words closing
CLOSING="$UPDATES_TEXT"
[ -n "$CLOSING" ] || CLOSING="To update later, update the way you installed."
# The sentence before the link and the paragraph after it come from the Module (share_words); if it can't run, only words that are true
# without it.
HAS_LINK=0
[ -z "$URL" ] || HAS_LINK=1
SHARE_BEFORE="$(printf '%s\n' "$SHARED_WITH" | share_words share-closing "$SHARE_STATE" "$HAS_LINK" before)" || SHARE_BEFORE="${URL:+Its link:}"
SHARE_AFTER="$(printf '%s\n' "$SHARED_WITH" | share_words share-closing "$SHARE_STATE" "$HAS_LINK" after)" || SHARE_AFTER=""
SHARE_TEXT=""
[ -z "$URL" ] || SHARE_TEXT="

$SHARE_BEFORE
$URL"
[ -z "$SHARE_AFTER" ] || SHARE_TEXT="$SHARE_TEXT

$SHARE_AFTER"
if confirm "$DONE$SHARE_TEXT

The first time you open it, Mordecai asks where your company file is. Ask your Company admin, or see step 7 in INSTALL.md.

$CLOSING

Tip: in Microsoft Edge, choose ... > Apps > Install this site as an app, to give Mordecai its own icon." "Open Mordecai"; then
  if [ -n "$URL" ]; then open "$URL"; else ms_with_retry app play; fi
fi
exit 0
