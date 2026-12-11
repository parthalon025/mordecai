---
status: accepted (owner, 2026-12-10; issue #274, spec #320, ticket #324)
---

# Setup may fetch a pinned, checksum-checked program into the setup folder when the computer's own installer can't

When the computer's own installer can't put a program in place (winget fails, asks for an administrator the Manager doesn't have, or isn't there), setup may download that program from its publisher into the setup folder and use it for Mordecai only. It downloads only a version pinned in the repository, checks the file against the pinned SHA-256 before it unpacks or runs anything, and changes nothing else on the computer. The owner's answer of 2026-12-10 (#274, Owner decisions): "Only when today's install fails, setup downloads the official Node.js 24 build, checks it against Node's published checksums, and runs it from the Manager's own setup folder. Setup says what it is doing at each step. If that fails too, setup stops and says what to ask IT for." The same answer makes Git Credential Manager on the Mac a per-user fallback.

## Context

- A Manager on a company PC usually has a standard-user account. Node.js's winget package installs for everyone on the computer, so Windows asks for an administrator and the install fails. Today setup then carries on as if it had worked and sends the Manager round again (spec #320).
- nodejs.org publishes a zip of each Windows build that runs from any folder, with no installer and no administrator, and a list of SHA-256 checksums for each release, signed by a Node.js release key.
- Setup runs before Node.js exists on the route without PowerShell, so the pins must be readable by cmd, by Windows PowerShell 5.1 and by the Mac's bash 3.2.
- Packages 2 (Git Credential Manager) and 11 (the Mac's Node.js) of #274 need the same kind of download, and reuse this record.

## Decision

### The downloads list

- One plain-text data file beside the installers: `scripts/install/downloads.txt`. One entry per line, five fields separated by single spaces: program, version, platform-chip, SHA-256, file name. Lines starting with `#` are comments.
- The version is three dot-separated numbers. The SHA-256 is 64 lowercase hex characters. The file name is the publisher's own (for Node.js on Windows, `node-v<version>-<platform-chip>.zip`). On disk, setup saves the download under a fixed name of its own (for Node.js, `node-download.zip` in the setup folder).
- The first entries are Node.js for `win-x64` and `win-arm64`: exactly one line for each, at or above the Node.js floor the Windows shells name. Packages 2 and 11 add their programs and chips to the same file, in the same format.
- The hash is checked against the pinned value in the repository, never against a checksum file fetched at run time.
- The gate's installer lint holds the format: five fields, a known program, a known platform-chip, a three-number version, 64 lowercase hex characters, the Node.js file name for its version and chip, one Node.js line per chip (Windows and Mac), one Node.js version across all its lines, and a Node.js major at or above the floor.

### The Node.js floor

- Each Windows shell names the Node.js floor (24) once, as one constant: `NODE_FLOOR` in `install-windows.cmd`, `$NodeFloor` in `install-windows.ps1`. Every comparison and every Node.js sentence uses that name. The gate holds the two values equal, and holds every "Node.js <n> or newer" and "needs <n> or newer" in the Windows shells and the setup Module equal to it. #366 extends that check to the Mac.

### The download

- HTTPS only, from the publisher's own host (for Node.js, nodejs.org's release folder for that version). No redirect is followed, unless the program's section in this record names the redirect host; then redirects are HTTPS-only and counted up to a most this record names. No certificate or revocation check is weakened. A failed HTTP answer is a failure.
- curl: `-q` is its first argument, so no personal settings file (`.curlrc`, and on Windows `_curlrc`) is read; CURL_CA_BUNDLE, SSL_CERT_FILE, SSL_CERT_DIR and CURL_HOME are unset for the call; no `-v`, `--verbose`, `--trace` or `--trace-ascii`. On Windows it is the system folder's curl, by full path. The Mac's fetch (package 11) and every Windows fetch follow this same rule. #326 owns its gate rule and fixtures; #343 owns the one retry after curl exits 35 or 60.
- The pin is read and checked for format before any download. A missing list, a missing line or a bad field stops setup before anything is fetched.
- A small mark file naming the version is written in the setup folder before the download, so the uninstaller counts the folder as Mordecai's even if the run stops.
- The hash is checked before unpacking. A mismatch deletes the file and stops; a hash that can't be worked out deletes the file and stops. Nothing is unpacked or run in either case.
- An unchecked file is never run. The file is unpacked into the setup folder only, and the unpacked program must report exactly the listed version before setup uses it.
- No saved setting or global setting changes, no administrator is used, no credential is stored, and no sentence names the user folder's path. PATH changes only for the run.
- Setup says what it is about to do before each step, and what it is doing during it (spec #320, decision 4, has the words).

### The test levers

Two environment variables, frozen names (ADR 0016), created by #326 in the installer lint's FROZEN_ENV list with their first readers:

- `MORDECAI_DOWNLOADS` names another downloads list to read. When it is set, setup says so first, in one line: "Setup is using the downloads list named by MORDECAI_DOWNLOADS, not its own."
- `MORDECAI_DOWNLOAD_DIR` names a local folder that stands in for the publisher's host: the installer copies the listed file from it instead of running curl, the way MORDECAI_ARCHIVE feeds the getter.

The pin check, the hash check, the unpack and the run check always run, with a lever set or not.

### Bumping a version

A version bump is one edit to the downloads list, in one pull request that shows:

1. The release's checksum list (for Node.js, `https://nodejs.org/dist/v<version>/SHASUMS256.txt.asc`) checked against the publisher's release keys (for Node.js, the nodejs/release-keys list), with the good-signature line.
2. Each hash copied from that checked list, not from the unsigned copy beside it.
3. Each file downloaded on its own and its SHA-256 recomputed, matching the copied hash.
4. `https://nodejs.org/dist/v<version>/<file name>` answering 200 with no redirect.

The reviewer re-runs the signature check and the recompute before merge. Raising the floor is an edit to both shells' constants and to the list in the same pull request; the gate fails a floor above the pins.

## Considered options

- **Ship Node.js inside Mordecai.zip.** Rejected by the owner (#274, Bundling): a full bundle is 164 to 208 MB per computer type and Mordecai.zip stays the release source.
- **Check against SHASUMS256.txt fetched at run time.** Rejected: a network that can change the download can change the checksum list beside it. The pin in the repository is what makes the file trusted, so a certificate the computer trusts can't make setup run a changed file.
- **Pin the versions inside each installer.** Rejected: three shells would carry their own copies and drift. One data file that every shell reads keeps a bump to one edit.
- **Send the Manager to the nodejs.org installer.** Rejected: that installer also needs an administrator.

## Consequences

- A standard-user Manager can finish setup with no administrator when winget can't install Node.js, and the setup folder holds a Node.js only Mordecai uses.
- The pins go stale as Node.js 24 releases come out; a bump follows the procedure above. Until a bump, setup fetches the pinned release, which still runs Mordecai.
- Packages 2 and 11 add their own sections below for their programs (and any redirect host they need), and follow every rule above.

## Git Credential Manager on the Mac

Package 2 of #274 (spec #369) makes Git Credential Manager a per-user fallback on the Mac: when a Mac has none, setup may download the pinned release into the setup folder and use it for setup's own Git calls. Every rule above holds; this section adds what differs.

- **The pins.** Two lines in the downloads list: program `git-credential-manager`, platform-chips `darwin-arm64` and `darwin-x64` (the Mac's chip names, set here and reused for the Mac's Node.js), and the publisher's file name `gcm-osx-<arm64|x64>-<version>.tar.gz`. The gate holds one line per Mac chip, the file name for its own chip and version, and no Windows line (Windows gets Git Credential Manager with Git for Windows).
- **The hosts and the one allowed redirect.** The download comes from the publisher's GitHub release, `https://github.com/git-ecosystem/git-credential-manager/releases/download/v<version>/<file name>`. github.com answers with a redirect to release-assets.githubusercontent.com. That one pair, github.com to release-assets.githubusercontent.com, is the one allowed redirect: it is followed HTTPS-only (on the request and on the redirect) and counted, at most one. nodejs.org serves its files with no redirect, so a redirect there is refused; GitHub serves every release file through one, so the Node.js rule can't hold here. A future change of GitHub's download host shows as the download stop and means one edit to the guide, which names the two hosts for IT.
- **curl's call form.** `/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q ...`: `-q` first, so no personal curl settings file applies; the four variables unset for the call; no `-v`, `--verbose`, `--trace` or `--trace-ascii`; no option that weakens certificate checking. The rule above, extended to the Mac.
- **No global change.** Setup's own Git calls get the downloaded program through per-process settings: an empty `credential.helper` first, which clears any helper list, then `!'<full path>'` to the program in the setup folder. No Git settings file is written, and Git Credential Manager's own configure is never run.
- **No download around a broken copy.** When an installed Git Credential Manager is there but won't start, setup stops and says so; it doesn't download another copy around it.
- **The sign-in.** Git Credential Manager keeps its sign-in in the Mac's login keychain. Setup never sees a token.

### The pin's trust and the bump procedure

The publisher ships no checksum file. The pin's trust rests on two checks made at pin time, both shown in the pull request that changes the pins:

1. **The hash.** Pin the newest release. For each Mac archive, the SHA-256 digest GitHub's release record lists for that asset (`gh api repos/git-ecosystem/git-credential-manager/releases/tags/v<version>`, the asset's `digest`) equals the SHA-256 recomputed from the archive's own download. The pull request shows both for each line.
2. **The signature.** CI's macOS job, on a pull request that changes the Git Credential Manager lines, downloads each pinned archive from the publisher's release, checks it against the list's hash and GitHub's digest, unpacks it into a scratch folder, and runs `codesign --verify --strict` on `git-credential-manager` and every `.dylib`. `codesign -dvv` (the Authority lines show only from that verbosity) must report the publisher's Developer ID Application authority, `Developer ID Application: Microsoft Corporation (UBF8T346G9)`, and its team identifier, `UBF8T346G9`. It runs nothing it unpacked. The pull request carries that step's output for both chips.
3. **The macOS floor.** Re-read the release notes' oldest supported macOS. The setup Module's floor constant follows it: macOS 14 for 3.x (the 3.0.2 notes: "macOS 14 or later"). A release that needs a newer macOS raises the floor in the same pull request, and the pull request says so.

The reviewer re-runs the digest compare and the recompute before merge. The first pins are 3.0.2, the newest release when they were made.

## Node.js on the Mac

Package 11 of #274 (spec #361) makes Node.js a per-user choice on the Mac: when Node.js 24 or newer is missing, setup may download the pinned archive for this Mac's chip into the setup folder and use it for Mordecai only, as one of two choices in the install question. Every rule above holds; this section adds what differs. The spec has the sentences; this record has the decisions.

- **The two chips.** `darwin-arm64` (Apple silicon) and `darwin-x64` (Intel), the Mac's chip names Git Credential Manager's section sets. The list gains one `node` line for each, at the same version as the Windows lines (the gate holds one Node.js version across every Node.js line). The publisher's file is `node-v<version>-darwin-arm64.tar.gz` or `node-v<version>-darwin-x64.tar.gz`; on disk setup saves it as `node-download.tar.gz` in the setup folder.
- **The pin's trust.** The same procedure as Windows ("Bumping a version"): each hash is copied from `SHASUMS256.txt.asc` after the signature checks against the nodejs/release-keys list, then recomputed from the archive's own download. Mac archives are listed in the same checksum file as the Windows zips.
- **The Mac's tools, each by full path.** `/usr/bin/curl` fetches, `/usr/bin/shasum -a 256` checks and `/usr/bin/tar` unpacks (one level stripped, into a fresh folder in the setup folder). A Mac has all three, so there is no "no built-in curl and tar" stop.
- **curl's call form.** `/usr/bin/env -u CURL_CA_BUNDLE -u SSL_CERT_FILE -u SSL_CERT_DIR -u CURL_HOME /usr/bin/curl -q ...`: `-q` first, the four variables unset for the call, no `-v`, `--verbose`, `--trace` or `--trace-ascii`, no option that weakens certificate checking (the form Git Credential Manager's section sets).
- **Zero redirects.** `https://nodejs.org/dist/v<version>/<file name>` answers 200 directly, so the Mac's fetch allows none: fetch_pinned's one curl call passes `-L --proto-redir =https --max-redirs 0` for nodejs.org (curl fails with code 47 on any redirect) and accepts only the requested address, so a redirect from nodejs.org is a failed download. The one redirect pair this record allows is Git Credential Manager's, and it does not apply here.
- **The chip read.** `sysctl -n hw.optional.arm64` printing `1` means arm64 (it prints 1 on Apple silicon in a Terminal running under Rosetta too); otherwise `uname -m` printing `arm64` means arm64 and `x86_64` means x64; anything else is an unknown chip. Both commands are called by bare name so the harness's stand-ins can answer them.
- **The question's two choices, and why the page choice stays.** When Node.js 24 or newer is missing and setup has this chip and a good pin, the question offers "Download Node.js for Mordecai only" (the default: no administrator, nothing else on the Mac changes) and "Open the download page" (today's choice). The page's installer changes the whole Mac and asks for an administrator's name and password, so the question says that; but a Manager who is an administrator, or whose IT prefers the system-wide install, keeps it, and its exit and Cancel behave as before. Removing it would take away a working path to fix a case the new choice already covers.
- **The fallback to today's dialog.** When setup can't read the chip, or the downloads list is missing or its Node.js line for this chip is damaged (a version that isn't three numbers, a hash that isn't 64 hex characters, a file name that isn't `node-v<version>-<chip>.tar.gz`), the question is today's dialog word for word, and the Terminal window says why no download is offered. Neither case stops setup.
