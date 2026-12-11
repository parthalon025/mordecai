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
- The gate's installer lint holds the format: five fields, a known program, a known platform-chip, a three-number version, 64 lowercase hex characters, the Windows Node.js file name for its version and chip, one Node.js line per Windows chip, and a Node.js major at or above the floor.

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
