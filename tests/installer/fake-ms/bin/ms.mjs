#!/usr/bin/env node
// A stand-in for Microsoft's ms CLI (@microsoft/cmr-cli 1.1.0) for the installer harness (tests/installer/run.ps1),
// which installs it through MORDECAI_CLI_PACKAGE. It never reaches Microsoft: it logs every call and does just enough
// of what the installers read back (ms.config.json, a git remote, exit codes, a URL), and the two edits the real CLI
// makes to the app's files: "app init" writes the CLI into package.json's devDependencies, and "app add data-source"
// regenerates generated/ for its SDK (imports of "@microsoft/cmr-apps/data").
// The harness packs it under the name and version the installers pin (New-FakeMsPackage), so the installers' check of
// the setup folder sees the tool they ask for; --version, the devDependency and the SDK follow that name.
//
// It is the only code that decides whether a call fits the contract snapshot (scripts/install/cli/contract.json, made by
// scripts/ms-contract.mjs from Microsoft's pinned tool): it resolves the longest command path the snapshot knows, checks
// each flag against that command's own options (whether it takes a value comes from the snapshot), and refuses anything
// else with the real tool's wording and a non-zero exit before it does anything (checkCall below). The installer lint asks it
// about every call the installers make, in its check-only mode.
//
// Microsoft builds the uploaded commit (#386): "app init" records the repo type it was given in ms.config.json (repoType: native,
// none or github, as the real tool writes it), and "app deploy" of a Git-backed app (native or github) prints "Build queued; waiting for
// completion..." and needs no build folder, as cmr-cli 1.1.0 asks Microsoft to build the pushed commit; its log entry still records
// whether a build folder was there (built). An app registered with repo type none, or with no repo type recorded, keeps the refusal
// without a build folder ("Build output 'dist' not found. Run your build first.").
//
// Environment (the harness sets these):
//   FAKE_MS_CONTRACT    the contract snapshot (required). The harness packs a copy into this package and names it; the
//                       installer lint names the repository's.
//   FAKE_MS_CHECK_ONLY  1: only check the call against the snapshot, then exit 0, or print the refusal and exit 1.
//   FAKE_MS_LOG         JSON lines, one per call: { at, argv, cwd, exit, nodeOptions, proxy, ...what it did } (nodeOptions: NODE_OPTIONS
//                       as the call got it, so the harness sees a certificate retry's trust option reach every later call; proxy:
//                       { https, http, noProxy, useEnvProxy }, the call's proxy variables, so it sees a proxy retry's do too; a user
//                       name and password in an address are written <credentials>)
//   FAKE_MS_STATE       folder for the sign-in state (default: the log's folder): fake-ms-accounts.json, the accounts the tool holds and
//                       which is active ({ "accounts": ["<name>", ...], "active": "<name>" or null }, #356), which a phase's preparation
//                       may seed (harness.psm1 Set-FakeMsAccounts). Without it the older fake-ms-signed-in flag (or FAKE_MS_SIGNED_IN)
//                       means the harness account alone, active. "auth login" signs in as the harness account and makes it active, as
//                       the real tool does; "auth logout" clears every account ("logout" in FAKE_MS_FAIL makes it fail instead).
//   FAKE_MS_REMOTES     folder for the bare git repositories "app init" links (default: <state>\remotes)
//   FAKE_GIT_HOST       the stand-in platform Git host's address (tests/installer/fake-git.mjs host, which serves FAKE_MS_REMOTES).
//                       "app init" links the copy to <host>/<app id>.git there, and writes the stand-in credential helper (FAKE_GIT,
//                       the path of fake-git.mjs) into the copy's own Git settings after an empty helper entry that clears any
//                       helper the computer has, as the real tool writes its keys there. Without it, the remote is the bare
//                       repository's folder (no sign-in).
//   FAKE_MS_SIGNED_IN   1: already signed in before the first call
//   FAKE_MS_AUTH_STYLE  cmr-1.1.0 (default): "auth status" exits 0 whether or not anyone is signed in, as the real 1.1.0
//                       does (AuthStatus-*.js prints a warning and returns; with --json it prints
//                       {"success":true,"signedIn":...,"activeAccount":...,"accounts":[...]}). A command that needs a
//                       token then signs in on its own when interactive.
//                       exit-code: exits 1 when signed out, as an earlier tool did; the installers still sign in then.
//   FAKE_MS_INTERACTIVE 1 (default) or 0: whether the real CLI would count this as interactive (stdin a console).
//   FAKE_MS_FAIL        comma list of calls that fail: version, auth-status, login, init, data-source,
//                       data-source:<connector>, data-source-late:<connector>, deploy, deploy-build, play, share, link, link-no-url, link-url-fail, login-hang. version-blocked is Windows' own refusal to
//                       start the tool (#278): "This program is blocked by group policy. ..." as plain text, no session line, exit 1. A failure is printed the way the real tool prints
//                       one (fail() below): the message in red on the error stream, for deploy a "Details:" line after it, then
//                       a "Session ID" line. A word names the call first, then the kind of failure: init-gcm-missing and
//                       init-gcm-start fail "app init --repo native" with the tool's Git Credential Manager sentence for not
//                       found and for could not be started, whatever the computer holds.
//                       A network that checks secure connections (#339), in the pinned tool's own sentences: cert-login fails
//                       "auth login", cert-init fails "app init", with "TLS certificate trust failed. ...", until the call runs with the
//                       trust option (--use-system-ca as a word of NODE_OPTIONS, as Node.js then trusts the computer's certificates);
//                       cert-init-presented fails "app init" with "The service presented a TLS certificate that could not be validated.
//                       ...", with or without the option (an incomplete chain the computer's certificates don't mend either);
//                       cert-init-always fails "app init" with the trust sentence even with the option; offline-init and offline-login fail
//                       "app init" and "auth login" as the tool does when it can't reach the service ("Network request failed for POST
//                       <made-up address>. DNS lookup failed - unable to resolve hostname."), with or without the option, until the call
//                       runs with NODE_USE_ENV_PROXY=1 and an HTTPS_PROXY, as Node.js 24 then goes through the proxy (#381);
//                       offline-init-always fails "app init" whatever the call carries, with the same sentence naming a made-up proxy
//                       address and a made-up user:secret@, so a stop that shows it uncleaned goes red.
//                       init-no-environment fails "app init" as the tool does when it can't give the Manager a developer environment (#284),
//                       only when no --environment-id is passed (with one, "app init" registers as usual): a first red print of three parts
//                       (the message, the service's reason on an indented line, the retry sentence), a second red print, and the session line.
//                       The kind follows the call, hyphenated; a colon marks a target only.
//                       deploy-build (#386) plays Microsoft's build of the pushed commit failing, for a Git-backed app only: after the
//                       "Build queued" line, a made-up build output on standard output, then (fail() below) "Build failed: <reason> (fake,
//                       FAKE_MS_FAIL=deploy-build). Commit SHA: <the commit>." in red on the error stream, a "Session ID" line, exit 1.
//                       init-timeout (#291) fails "app init" the same way when the Developer environment took too long ("Timed out waiting for a
//                       Developer environment to provision. Try again."), only with no --environment-id. init-aadsts fails "app init" with a made-up
//                       AADSTS53003 Conditional Access sentence (made-up trace and correlation ids and a timestamp), one red print and the session
//                       line. init-accounts fails "app init", with or without an ID, as the tool does when more than one account is cached and none
//                       is chosen: two made-up addresses on indented lines, then the tool's "Run `ms auth switch` ..." line, in one red print.
//                       init-other-account (#356) fails "app init" unless the harness account is active: with another account active, Microsoft's
//                       refusal naming a made-up second address and a made-up tenant GUID; with several accounts and none active, the
//                       init-accounts text. logout fails "auth logout" (the accounts stay as they were).
//                       login-plain (#294) fails "auth login" with a sentence that has no cause in it ("Sign-in failed (fake, FAKE_MS_FAIL=login-plain)."):
//                       no Microsoft error code, so the sign-in stop keeps today's sentence. login keeps its AADSTS50020 text.
//                       login-hang (#355) never fails: "auth login" does its window check, prints the real tool's "Opening your browser to sign
//                       in \u2014 complete the sign-in there to continue..." (em dash), starts one child program, records both process ids in the
//                       state folder (fake-ms-hang.jsonl) and waits for ever (hang() below).
//                       init-creation-off (#293) fails "app init" as the tool is assumed to when app creation with the command line is off
//                       for the environment, only when an --environment-id is passed (with none the tool goes its own way and registers as
//                       usual): one red print, "App creation with the command line interface is not allowed in the environment", marked as
//                       assumed wording (Microsoft's real text is not documented; spec #281, Further Notes 1), and the session line.
//                       init-remote-proxy (#377, #382) is not a failure: "app init" links the copy to an https:// address on a .invalid
//                       host (https://git.fake-ms.invalid/<app id>.git) instead of the stand-in Git host, so the upload goes to the run's
//                       proxy, the only way it can get anywhere: through a closed port the harness holds it reaches nothing, and
//                       through the stand-in host's proxy (refuse, sign-in) it is one CONNECT that is answered there.
//                       The link call's two silent failures (#295): link-no-url makes "app share link create" exit 0 and print one line with no web
//                       address ("Share link created for '<name>'.") and one red warning line on the error stream ("Warning: no link was returned
//                       (FAKE_MS_FAIL=link-no-url)."), which a route must not say after "Microsoft said:" because the call exited 0; link-url-fail makes it print its usual share address on standard output,
//                       one red line on the error stream ("The fake ms CLI was told to fail (FAKE_MS_FAIL=link-url-fail)."), and exit 1. link fails
//                       the call as the other words do (red, a session line, exit 1, no address).
//                       data-source-late:<connector> fails the add for that connector as data-source does, but only after it changed
//                       files: a half-written client file (its first half) and a second connection reference in the registration, so a
//                       rollback is shown against real damage. The log entry records the file (halfWritten).
//   Git Credential Manager: "app init --repo native" runs the pinned tool's own check before it writes anything
//                       (gcm-check.mjs, a copy of the tool's rules that never imports the installers' code), and refuses as the
//                       tool does: its sentence in red, a "Session ID" line, exit 1. The log records the refusal (gcm).
//   A new computer (spec #344, ticket #349): "app list" lists the apps "app init" registered earlier in the sandbox (from FAKE_MS_LOG; the
//                       last successful "app deploy" is the publish time, empty when never published), then the made-up ones FAKE_MS_APPS
//                       names (JSON: [{ "name", "published", "environmentId", "edit" }]); none by default. With --environment-id, only that
//                       environment's; with --permission edit, only those it can update. "app clone --app <id> [--environment-id <id>] <folder>"
//                       prints "Checking Git Credential Manager...", runs the tool's Git Credential Manager check, refuses a folder that isn't
//                       empty as the real tool does, clones the app's repository from the stand-in Git host with the stand-in credential helper
//                       (a made-up app's is one file, ANOTHER-APP.md, not a copy of Mordecai), then writes that helper into the clone's own Git settings
//                       after an empty entry, exactly as "app init" does. FAKE_MS_FAIL words: list fails the list; list-hang logs the call and
//                       waits LIST_WAIT_SECONDS plus 30 seconds, past setup's limit, then lists a made-up app; clone fails the download.
//   FAKE_MS_SKIP        a comma list of <connector id>:<method> (office365:SendEmailV2): what a data policy does. An "app add data-source" for
//                       a listed connector leaves each listed method (its comment and its body) out of that connector's client file in
//                       generated/services, prints "Skipped <n> of <m> actions due to your organization's connector policy." (m is the
//                       method count before) and exits 0, as the real tool does. It records each file it trimmed in its state folder
//                       (fake-ms-trimmed.json). It refuses (a message on the error stream, exit 2, nothing changed) an entry that names a
//                       connector with no client file or a method the file does not hold, so a typo cannot give a false green.
//                       Unset, an add behaves as it always did.
//   FAKE_MS_PRISTINE    a folder holding the unmodified generated folder (its services folder). A later add for a connector whose file this
//                       tool itself trimmed restores that file from there first, so IT allowing the action shows as the method coming back. A
//                       file this tool never trimmed is never touched, so a copy seeded from an older release stays byte for byte as it was.
//                       The harness sets it from a scenario's Pristine (Windows) / pristine (Mac) field, to the working tree's generated folder.
//   FAKE_MS_WINDOW      a folder the harness answers in (Invoke-Installer -WindowChecks). "auth login", "app init" and
//                       "app add data-source" print a window check line on standard output and wait for the harness to
//                       answer that it saw the line in the black window while the call was running. They record stdout:
//                       "window" (answered), "console" (a real console) or "redirected" (no answer: the installer took
//                       standard output away from the window, where the real tool's prompts and sign-in would never reach
//                       the person).
//   CI                  true (exactly; a scenario's Env sets it): what the real 1.1.0 does then. It reads CI=true as "don't
//                       ask questions" and as "sign in as a service principal" (the path of its MS_CLI_USE_SP_AUTH switch), and
//                       nothing turns that off. Without the three MS_CLI_SP_ credentials, every call but --version fails before
//                       it does anything else: the service-principal sentence (serviceOnly below) and a "Session ID" line,
//                       printed as fail() prints a failure, then exit 4. Check-only mode ignores CI: the installer lint runs
//                       there in GitHub Actions, where CI=true, and only asks whether a call fits the snapshot.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { styleText } from "node:util";
import { GCM_SENTENCES, gcmCheck } from "./gcm-check.mjs";

const env = process.env;
// A proxy variable's value with any user name and password written <credentials> (#381): no harness log ever holds one.
const withoutCredentials = (value) => String(value ?? "").replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^@/]*@/i, "$1<credentials>@");
// HTTPS_PROXY, HTTP_PROXY, NO_PROXY and NODE_USE_ENV_PROXY as this call had them, in any letter case (FAKE_MS_LOG's proxy, #377), any
// user name and password left out.
const proxyVariables = () => {
  const of = (name) => withoutCredentials(env[Object.keys(env).find((k) => k.toUpperCase() === name) ?? name]);
  // exact: each letter case as it is, which a Mac keeps apart, in two objects with the same keys (fake-npm.mjs proxyOf's): never
  // HTTPS_PROXY beside https_proxy in one object, which the Windows harness's ConvertFrom-Json refuses.
  const spelled = (spell) => ({ https: withoutCredentials(env[spell("HTTPS_PROXY")]), http: withoutCredentials(env[spell("HTTP_PROXY")]), noProxy: String(env[spell("NO_PROXY")] ?? "") });
  const exact = { upper: spelled((n) => n), lower: spelled((n) => n.toLowerCase()) };
  return { https: of("HTTPS_PROXY"), http: of("HTTP_PROXY"), noProxy: of("NO_PROXY"), useEnvProxy: of("NODE_USE_ENV_PROXY"), exact };
};
const argv = process.argv.slice(2);
const logFile = env.FAKE_MS_LOG || path.join(os.tmpdir(), "mordecai-fake-ms.log");
const stateDir = env.FAKE_MS_STATE || path.dirname(logFile);
const remotesDir = env.FAKE_MS_REMOTES || path.join(stateDir, "remotes");
const signedInFile = path.join(stateDir, "fake-ms-signed-in");
const accountsFile = path.join(stateDir, "fake-ms-accounts.json");
// The account "auth login" signs in as: the harness's own.
const HARNESS_ACCOUNT = "harness@contoso.example";
const fails = new Set((env.FAKE_MS_FAIL || "").split(",").map((s) => s.trim()).filter(Boolean));
const authStyle = env.FAKE_MS_AUTH_STYLE || "cmr-1.1.0";
const interactive = env.FAKE_MS_INTERACTIVE !== "0" && !argv.includes("--non-interactive");
const CONFIG = "ms.config.json";
const URL_BASE = "https://apps.fake-ms.invalid";
// The Git host init-remote-proxy links a copy to: a .invalid name no resolver answers, reached only through the run's proxy.
const PROXY_ONLY_HOST = "https://git.fake-ms.invalid";
const checkOnly = env.FAKE_MS_CHECK_ONLY === "1";
// This package's own name and version, as the harness packed it.
const self = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The SDK this CLI's code generator writes for: managed-apps-cli wrote @microsoft/managed-apps, cmr-cli writes
// @microsoft/cmr-apps (scripts/install/setup-check.mjs, CODEGEN_PARTNER).
const SDK = self.name === "@microsoft/managed-apps-cli" ? "@microsoft/managed-apps" : "@microsoft/cmr-apps";

const extra = {};
// One line of FAKE_MS_LOG for this call (exit null: a call still running, login-hang's).
function logCall(code) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), argv, cwd: process.cwd(), exit: code, nodeOptions: env.NODE_OPTIONS ?? "", proxy: proxyVariables(), ...extra })}\n`);
}
function finish(code, ...lines) {
  for (const line of lines) (code === 0 ? process.stdout : process.stderr).write(`${line}\n`);
  logCall(code);
  process.exit(code);
}

// One print of the error stream in red, as the real tool prints its errors through Node's colour helper, which drops the
// colour on a stream that isn't a console unless FORCE_COLOR is set.
const red = (text) => process.stderr.write(`${styleText("red", text, { stream: process.stderr })}\n`);

// A failed command, printed as cmr-cli 1.1.0 prints one (its Cli-*.js catch): the message in red on the error stream, a
// "Details: <server message>" line when the service gave one, then "Session ID: <id>", each a print of its own. Exit code 1
// unless the tool's own code for that failure differs (4 for the service-principal refusal).
function fail(message, details = "", exit = 1) {
  red(message);
  if (details) red(`Details: ${details}`);
  red(`Session ID: ${crypto.randomUUID()}`);
  finish(exit);
}

// Microsoft's build of the pushed commit failing (FAKE_MS_FAIL=deploy-build): the build output the tool shows before its failure. Made up.
const DEPLOY_BUILD_LOG = [
  "[build] Fake build log (FAKE_MS_FAIL=deploy-build): installing the app's parts from package-lock.json",
  "[build] > mordecai@0.0.0 build",
  "[build] > vite build",
  "[build] error during build: [vite]: Rollup failed to resolve import (fake)",
];

// What "app init" prints with no environment ID when the service gives the Manager no developer environment (#284): the tool's own
// wrapper text (the message, the reason after the status on an indented line, the retry sentence), then its top-level print. The service's
// words and the status are made up.
const NO_ENVIRONMENT = [
  "Failed to resolve a developer environment.\n  Could not provision a Developer environment for your tenant (status 403): Routing is off (fake, FAKE_MS_FAIL=init-no-environment).\nTo retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.",
  "Command failed: app init.",
];

// The same two prints when the Developer environment took too long (#291): the reason after the wrapper message is the tool's timeout sentence.
const NO_ENVIRONMENT_TIMEOUT = [
  "Failed to resolve a developer environment.\n  Timed out waiting for a Developer environment to provision. Try again.\nTo retry, run the same command again. Alternatively, pass --environment-id <id> to use a known environment.",
  "Command failed: app init.",
];
// A made-up Conditional Access refusal with an AADSTS code (#291), as the Microsoft sign-in library words one; the ids are made up.
const AADSTS_REFUSED =
  "AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance. Trace ID: 0f8e3c2a-1b4d-4e5f-8a9b-0c1d2e3f4a5b Correlation ID: 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d Timestamp: 2026-12-10 09:41:07Z (fake, FAKE_MS_FAIL=init-aadsts)";
// More than one account cached and none chosen (#291): the tool's message, the two made-up addresses on indented lines, then its next step.
const accountsCached = (word) =>
  `Multiple accounts are cached and no active account is selected.\n  ana@contoso.example\n  ben@fabrikam.example\nRun \`ms auth switch\` to choose the account to use (fake, FAKE_MS_FAIL=${word}).`;
const ACCOUNTS_CACHED = accountsCached("init-accounts");
// Another organization's account active when registering (#356): Microsoft's refusal, naming a made-up second address and a made-up
// tenant GUID, so a stop that shows the line uncleaned goes red.
const OTHER_ACCOUNT_REFUSED =
  "AADSTS50020: User account 'guest.person@northwind.example' from identity provider 'https://sts.windows.net/7d3c2b1a-0f9e-4d8c-b7a6-5e4f3d2c1b0a/' does not exist in tenant 'Contoso' and cannot access the application in that tenant (fake, FAKE_MS_FAIL=init-other-account).";

// App creation with the command line is off for the environment an ID names (#293). The wording is assumed: Microsoft documents the setting,
// not the text the tool prints when it is off, so the sentence says so.
const CREATION_OFF = "App creation with the command line interface is not allowed in the environment (assumed wording, fake, FAKE_MS_FAIL=init-creation-off).";

// CI=true makes the real 1.1.0 sign in as a service principal, and without its three credentials every call but --version
// fails with this sentence, exit 4 (checked on 2026-12-10 with an empty profile). See CI in the environment list above.
// The pinned tool's sentences (cmr-cli 1.1.0, Cli-*.js) for a certificate Node.js doesn't trust, one the service presented that couldn't
// be validated, and a service it couldn't reach. The address is made up and reaches nothing.
const TLS_TRUST_FAILED =
  "TLS certificate trust failed. Configure your operating system and Node.js to trust your organization's certificate authority, then try again. Contact your network administrator if you do not manage the trust configuration.";
const TLS_PRESENTED =
  "The service presented a TLS certificate that could not be validated. Try again later. If the problem continues, contact Microsoft support and include the CLI session ID.";
const OFFLINE = "Network request failed for POST https://api.fake-ms.invalid/apps. DNS lookup failed - unable to resolve hostname.";
// The same sentence naming a made-up proxy address and a made-up user name and password (offline-<call>-always, #381), so a stop that
// shows the tool's line without cleaning it goes red.
const OFFLINE_PROXY =
  "Network request failed for POST https://api.fake-ms.invalid/apps. Proxy http://user:secret@proxy.fake-ms.invalid:8080 refused the tunnel - connect ECONNREFUSED 10.0.0.5:8080.";
// Whether this call runs with Node.js trusting the computer's certificates: the trust option as a word of NODE_OPTIONS.
const trustsComputer = () => String(env.NODE_OPTIONS ?? "").split(/\s+/).includes("--use-system-ca");
// Whether this call goes through a proxy the way Node.js 24 does (#377): NODE_USE_ENV_PROXY=1 and an HTTPS_PROXY, in any letter case.
const usesEnvProxy = () => proxyVariables().useEnvProxy === "1" && proxyVariables().https !== "";
// A call that fails on the network the way the FAKE_MS_FAIL words for it say (cert-<call> until the trust option, cert-<call>-presented
// and cert-<call>-always with or without it; offline-<call> until the call goes through a proxy, offline-<call>-always whether or not),
// or goes on.
function networkFails(call) {
  if (fails.has(`cert-${call}-always`)) fail(TLS_TRUST_FAILED);
  if (fails.has(`cert-${call}-presented`)) fail(TLS_PRESENTED);
  if (fails.has(`offline-${call}-always`)) fail(OFFLINE_PROXY);
  if (fails.has(`offline-${call}`) && !usesEnvProxy()) fail(OFFLINE);
  if (fails.has(`cert-${call}`) && !trustsComputer()) fail(TLS_TRUST_FAILED);
}

const serviceOnly =
  "Service principal environment variables MS_CLI_SP_CLIENT_ID, MS_CLI_SP_CLIENT_SECRET, and MS_CLI_SP_TENANT_ID must be set to non-blank values. Provide all three credentials for service-principal authentication, or disable SP/CI authentication to use user authentication. Selected service-principal authentication does not fall back to a cached identity.";
if (env.CI === "true" && !checkOnly && !(argv.length === 1 && argv[0] === "--version")) {
  extra.ci = "service-principal";
  fail(serviceOnly, "", 4);
}

/**
 * Whether a call fits the contract snapshot. Fits: { path, words, flags } ("app share a@b" -> path "app share", words
 * [app, share, a@b], flags { long name: value or true }). Refused: { refusal: [lines], exit } in the real tool's words:
 * commander's "error: unknown option", "argument missing" and "too many arguments" (exit 1); the router's "Unknown type"
 * for a type a group doesn't list, and its "Unknown command" for any other command, both with the exit code of the
 * snapshot's probe, whose recorded refusal is the unknown command's text.
 */
function checkCall(contract, args) {
  const commands = contract.commands;
  const probe = contract.probe;
  const refuse = (lines, exit = 1) => ({ refusal: lines, exit });
  const lead = [];
  for (const a of args) {
    if (a.startsWith("-")) break;
    lead.push(a);
  }
  // The longest path the snapshot knows (the tool itself, "", is always one), and the words after it.
  let n = lead.length;
  while (n > 0 && (!commands[lead.slice(0, n).join(" ")] || commands[lead.slice(0, n).join(" ")].group)) n--;
  const at = lead.slice(0, n).join(" ");
  if (!commands[at]) return refuse([`mordecai-fake-ms: the snapshot records no help for 'ms ${at}'.`], 2);
  if (commands[at].missing) return refuse([`mordecai-fake-ms: the snapshot records 'ms ${at}' as missing from the tool.`], 2);
  if (n === 0 && lead.length) {
    const group = Object.keys(commands).find((g) => commands[g].group && lead.slice(0, g.split(" ").length).join(" ") === g && lead.length > g.split(" ").length);
    if (group) {
      const type = lead[group.split(" ").length];
      if (!commands[group].types.some((t) => t.split(" ")[0] === type)) {
        return refuse([`Unknown type '${type}' for 'ms ${group}'. Run "ms ${group} --help" for available types.`, "Session ID: <id>"], probe.exit);
      }
    }
    const known = Object.keys(commands).filter(Boolean);
    if (!known.some((p) => p.split(" ")[0] === lead[0])) {
      return refuse(probe.stderr.trimEnd().split("\n").map((line) => line.replaceAll(probe.args[0], lead[0])), probe.exit);
    }
    if (lead[1] && !known.some((p) => p.split(" ").slice(0, 2).join(" ") === lead.slice(0, 2).join(" "))) {
      return refuse([`Unknown command '${lead[1]}' under 'ms ${lead[0]}'. Run "ms ${lead[0]} --help" for available commands.`, "Session ID: <id>"], probe.exit);
    }
    return refuse([`mordecai-fake-ms: 'ms ${lead.join(" ")}' isn't in the contract snapshot (scripts/install/cli/contract.json): no installer calls it.`], 2);
  }
  const command = commands[at];
  const flags = {};
  const positional = lead.slice(n);
  for (let i = lead.length; i < args.length; i++) {
    const a = args[i];
    if (a === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (!a.startsWith("-") || a === "-") {
      positional.push(a);
      continue;
    }
    const [name, inline] = a.startsWith("--") ? a.slice(2).split(/=(.*)/s) : [a.slice(1, 2), a.length > 2 ? a.slice(2) : undefined];
    const option = command.options.find((o) => (a.startsWith("--") ? o.long === name : o.alias === name));
    if (!option || (inline !== undefined && option.value === false)) return refuse([`error: unknown option '${a}'`]);
    if (inline !== undefined) flags[option.long] = inline;
    else if (option.value === true) {
      if (i + 1 >= args.length) return refuse([`error: option '${option.flags}' argument missing`]);
      flags[option.long] = args[++i];
    } else if (option.value === "optional" && i + 1 < args.length && !args[i + 1].startsWith("-")) flags[option.long] = args[++i];
    else flags[option.long] = true;
  }
  if (positional.length && !command.positional) {
    const name = at.split(" ").pop() || "ms";
    return refuse([`error: too many arguments for '${name}'. Expected 0 arguments but got ${positional.length}.`]);
  }
  return { path: at, words: [...lead.slice(0, n), ...positional], flags };
}

// The snapshot gate, before anything else: a call the snapshot doesn't allow is refused here and does nothing.
let contract;
try {
  contract = JSON.parse(fs.readFileSync(env.FAKE_MS_CONTRACT || "", "utf8"));
} catch {
  process.stderr.write(`mordecai-fake-ms: FAKE_MS_CONTRACT must name the contract snapshot (scripts/install/cli/contract.json); it is ${JSON.stringify(env.FAKE_MS_CONTRACT ?? "")}.\n`);
  process.exit(2);
}
const checked = checkCall(contract, argv);
if (checked.refusal) {
  for (const line of checked.refusal) red(line.replace(/: <id>$/, `: ${crypto.randomUUID()}`));
  if (checkOnly) process.exit(1);
  extra.refused = checked.refusal[0];
  finish(checked.exit);
}
if (checkOnly) process.exit(0);
// "app add data-source --connector shared_x --as action" -> words [app, add, data-source], flags { connector, as }
const { words, flags } = checked;

// Where this call's standard output goes: a real "console"; the harness's black window ("window": the harness answered
// the window check line printed here, FAKE_MS_WINDOW); "redirected" (no answer within 10 s: what was printed never reached
// the window while the call ran); or "unknown" (no harness). The identity of a pipe can't be told on Windows (Node.js gives
// a handle's number, which differs in a child that inherits the same pipe), so the harness is asked whether it saw the line.
const WINDOW_CHECK_SECONDS = 10;
function stdoutIs() {
  if (process.stdout.isTTY) return "console";
  if (!env.FAKE_MS_WINDOW) return "unknown";
  const id = crypto.randomUUID().replace(/-/g, "");
  fs.writeSync(1, `(fake ms: window check ${id})\n`);
  const answer = path.join(env.FAKE_MS_WINDOW, id);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (let waited = 0; waited < WINDOW_CHECK_SECONDS * 1000; waited += 100) {
    if (fs.existsSync(answer)) return "window";
    Atomics.wait(pause, 0, 0, 100);
  }
  return "redirected";
}

const readConfig = () => (fs.existsSync(CONFIG) ? JSON.parse(fs.readFileSync(CONFIG, "utf8")) : null);
const writeConfig = (config) => fs.writeFileSync(CONFIG, `${JSON.stringify(config, null, 2)}\n`);
// The accounts the tool holds and which is active (FAKE_MS_STATE above): { accounts: [names], active: name or null }.
function accountsHeld() {
  if (fs.existsSync(accountsFile)) {
    const held = JSON.parse(fs.readFileSync(accountsFile, "utf8"));
    return { accounts: Array.isArray(held.accounts) ? held.accounts : [], active: held.active ?? null };
  }
  if (env.FAKE_MS_SIGNED_IN === "1" || fs.existsSync(signedInFile)) return { accounts: [HARNESS_ACCOUNT], active: HARNESS_ACCOUNT };
  return { accounts: [], active: null };
}
const holdAccounts = (held) => {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(accountsFile, `${JSON.stringify(held)}\n`);
};
const isSignedIn = () => accountsHeld().accounts.length > 0;
// Signs in as the harness account and makes it the active one, keeping any other account the tool holds.
const signIn = () => {
  const { accounts } = accountsHeld();
  holdAccounts({ accounts: accounts.includes(HARNESS_ACCOUNT) ? accounts : [...accounts, HARNESS_ACCOUNT], active: HARNESS_ACCOUNT });
};
const git = (args, cwd = process.cwd()) => spawnSync("git", args, { cwd, encoding: "utf8" });

// A command that needs a token. The real CLI signs in on its own (a browser opens) when interactive, and refuses when not.
function needToken() {
  if (isSignedIn()) return;
  if (!interactive) {
    fail("You are not signed in. Interactive sign-in is required, but the CLI is running in non-interactive mode. Run `ms auth login` to sign in, then retry.");
  }
  extra.implicitSignIn = true;
  signIn();
  process.stdout.write("Opening your browser to sign in - complete the sign-in there to continue... (fake: signed in)\n");
}

function needConfig() {
  const config = readConfig();
  if (!config) fail(`${CONFIG} is required. Run this command from a directory created by \`ms app create\`.`);
  return config;
}

// What the real "app init" does to package.json: the CLI goes into devDependencies at its own version, and the CLI
// under its earlier name comes out. Written only when that changes something, in npm's shape (2 spaces, sorted keys).
// Returns "unchanged", "changed" or "none" (no package.json).
function recordSelf() {
  if (!fs.existsSync("package.json")) return "none";
  const text = fs.readFileSync("package.json", "utf8");
  const manifest = JSON.parse(text);
  const dev = { ...manifest.devDependencies, [self.name]: self.version };
  if (self.name !== "@microsoft/managed-apps-cli") delete dev["@microsoft/managed-apps-cli"];
  manifest.devDependencies = Object.fromEntries(Object.keys(dev).sort((a, b) => a.localeCompare(b, "en")).map((k) => [k, dev[k]]));
  const next = `${JSON.stringify(manifest, null, 2)}\n`;
  if (next === text) return "unchanged";
  fs.writeFileSync("package.json", next);
  return "changed";
}

// What the real code generator leaves in generated/: every service imports this CLI's SDK. Returns the files changed.
function regenerate() {
  const changed = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.ts$/.test(e.name)) {
        const text = fs.readFileSync(full, "utf8");
        const next = text.replace(/(['"])@microsoft\/[^'"/]+\/data\1/g, (_, q) => `${q}${SDK}/data${q}`);
        if (next !== text) {
          fs.writeFileSync(full, next);
          changed.push(path.relative(process.cwd(), full).split(path.sep).join("/"));
        }
      }
    }
  };
  if (fs.existsSync("generated")) walk("generated");
  return changed;
}

// ---- The data policy (FAKE_MS_SKIP, FAKE_MS_PRISTINE): what an add leaves out of a connector's client file ----

const TRIMMED_FILE = path.join(stateDir, "fake-ms-trimmed.json");
const readTrimmed = () => (fs.existsSync(TRIMMED_FILE) ? JSON.parse(fs.readFileSync(TRIMMED_FILE, "utf8")) : []);
// A method of a generated client class: a public static one, after its comment block (/** ... */) and up to the class's two-space closing brace.
const METHOD = /^ {2}public static (?:async )?(\w+)\b/;
const methodsOf = (lines) => lines.flatMap((line, i) => (METHOD.test(line) ? [{ name: METHOD.exec(line)[1], at: i }] : []));
// The client file whose class holds this data source name, under generated/services (null: none).
function serviceFileOf(connector) {
  const dir = path.join("generated", "services");
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort()) {
    if (fs.readFileSync(path.join(dir, name), "utf8").includes(`dataSourceName = '${connector}'`)) return path.join(dir, name).split(path.sep).join("/");
  }
  return null;
}
/** The entries of FAKE_MS_SKIP as { entry, connector, method }. */
const skipEntries = () =>
  (env.FAKE_MS_SKIP || "").split(",").map((e) => e.trim()).filter(Boolean).map((e) => ({ entry: e, connector: e.split(":")[0], method: e.split(":").slice(1).join(":") }));
/** A sentence for an entry that names a connector with no client file or a method the connector being added does not hold; null when all fit. */
function refuseSkip(entries, connector) {
  for (const e of entries) {
    const file = e.connector && serviceFileOf(e.connector);
    if (!e.method || !file) return `FAKE_MS_SKIP entry '${e.entry}' names ${e.method ? `a connector with no client file (${e.connector})` : "no method"}.`;
    if (e.connector === connector && !methodsOf(fs.readFileSync(file, "utf8").split("\n")).some((m) => m.name === e.method)) return `FAKE_MS_SKIP entry '${e.entry}' names a method that ${file} does not hold.`;
  }
  return null;
}
/** The text of a client file without these methods: each one's comment block, body and the blank line after it. */
function withoutMethods(text, names) {
  const lines = text.split("\n");
  const drop = new Set();
  for (const m of methodsOf(lines).filter((x) => names.includes(x.name))) {
    let from = m.at;
    while (from > 0 && lines[from - 1] !== "  /**" && /^ {3}\*|^ {2}\/\*\*/.test(lines[from - 1])) from--;
    if (lines[from - 1] === "  /**") from--;
    let to = m.at;
    while (to < lines.length && lines[to] !== "  }") to++;
    if (lines[to + 1] === "") to++;
    for (let i = from; i <= to; i++) drop.add(i);
  }
  return lines.filter((_, i) => !drop.has(i)).join("\n");
}
/** What the policy does to one connector's add: puts back a file this tool trimmed (when the pristine folder is set), then trims the listed methods. Returns the Skipped line or null. */
function applyPolicy(connector, entries) {
  const trimmed = readTrimmed();
  const file = serviceFileOf(connector);
  if (file && trimmed.includes(file) && env.FAKE_MS_PRISTINE) {
    const original = path.join(env.FAKE_MS_PRISTINE, "services", path.basename(file));
    if (fs.existsSync(original)) {
      fs.copyFileSync(original, file);
      fs.writeFileSync(TRIMMED_FILE, `${JSON.stringify(trimmed.filter((f) => f !== file), null, 2)}\n`);
      extra.restored = file;
    }
  }
  const mine = entries.filter((e) => e.connector === connector).map((e) => e.method);
  if (!mine.length) return null;
  const text = fs.readFileSync(file, "utf8");
  const before = methodsOf(text.split("\n")).length;
  fs.writeFileSync(file, withoutMethods(text, mine));
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(TRIMMED_FILE, `${JSON.stringify([...new Set([...readTrimmed(), file])], null, 2)}\n`);
  extra.skipped = mine;
  return `Skipped ${mine.length} of ${before} actions due to your organization's connector policy.`;
}

// The command, without the words after it ("app clone <folder>" is "app clone"; the folder stays in words).
const verb = checked.path ?? words.join(" ");

if (flags.version === true || verb === "version") {
  // Windows' refusal when AppLocker blocks the tool's start (#278): cmd.exe's own words as plain text on the error stream, no colour and no
  // session line, as the real refusal has none; the tool never ran, so exit 1.
  if (fails.has("version-blocked")) finish(1, "This program is blocked by group policy. For more information, contact your system administrator.");
  if (fails.has("version")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=version).");
  finish(0, `${self.version} (mordecai-fake-ms)`);
}

if (flags.help === true || words.length === 0) {
  finish(0, "ms (mordecai-fake-ms): a stand-in for Microsoft's CLI, used by tests/installer. Commands: auth status|login|logout, app init|add data-source|deploy|play|share|list|clone.");
}

// A sign-in whose browser never comes back (#355): the real tool's line, with its em dash (it prints it only on a console; this prints it
// always), one child program standing in for what the real tool starts for the browser, both process ids recorded in the state folder
// (fake-ms-hang.jsonl, one line a hang: { at, pids: [this, the child] }, read by the harness's ChildrenEnded check), the call logged
// (exit null: it never ends by itself), then a wait for ever. Only setup's time limit, or the harness's idle limit, ends it.
function hang() {
  process.stdout.write("Opening your browser to sign in \u2014 complete the sign-in there to continue...\n");
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1 << 30)"], { stdio: "ignore" });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.appendFileSync(path.join(stateDir, "fake-ms-hang.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), pids: [process.pid, child.pid] })}\n`);
  extra.hang = true;
  logCall(null);
  // Blocks here for ever, so nothing after the call (a sign-in, an exit) ever runs.
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (;;) Atomics.wait(pause, 0, 0, 60_000);
}

if (verb === "auth status") {
  if (fails.has("auth-status")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=auth-status).");
  // In the real tool's shape: every account it holds, the active one marked; activeAccount null when none is active.
  const held = accountsHeld();
  const accountOf = (username) => ({ username, homeAccountId: `fake-home-account-${held.accounts.indexOf(username) + 1}` });
  extra.signedIn = held.accounts.length > 0;
  extra.accounts = held.accounts;
  extra.active = held.active;
  if (authStyle === "cmr-1.1.0" && flags.json === true) {
    const activeAccount = held.active ? accountOf(held.active) : null;
    finish(0, JSON.stringify({ success: true, signedIn: extra.signedIn, activeAccount, accounts: held.accounts.map((u) => ({ ...accountOf(u), isActive: u === held.active })) }));
  }
  if (held.active) finish(0, `Signed in as ${held.active} (account ID: ${accountOf(held.active).homeAccountId})`);
  finish(authStyle === "cmr-1.1.0" ? 0 : 1, "Not signed in. Run `ms auth login` to authenticate.");
}

if (verb === "auth login") {
  extra.stdout = stdoutIs();
  networkFails("login");
  if (fails.has("login-hang")) hang();
  if (fails.has("login")) fail("AADSTS50020: User account from identity provider does not exist in tenant (fake, FAKE_MS_FAIL=login).");
  // A failure with no cause in it (#294): no AADSTS code, no certificate or network sentence.
  if (fails.has("login-plain")) fail("Sign-in failed (fake, FAKE_MS_FAIL=login-plain).");
  signIn();
  finish(0, `Signed in as ${HARNESS_ACCOUNT}`);
}

if (verb === "auth logout") {
  extra.before = accountsHeld().accounts;
  if (fails.has("logout")) fail("Sign-out failed (fake, FAKE_MS_FAIL=logout).");
  holdAccounts({ accounts: [], active: null });
  fs.rmSync(signedInFile, { force: true });
  finish(0, "Successfully logged out. All cached credentials have been cleared.");
}

// The repo type "app init" writes into ms.config.json, as the real tool does: native (a platform-managed repository; also when --repo is
// left out, as this stand-in always provisions one), none (the build-your-own flow) or github (--repo <repository address>).
function repoTypeOf(repo) {
  if (repo === "none") return "none";
  return typeof repo === "string" && repo !== "native" ? "github" : "native";
}

if (verb === "app init") {
  extra.stdout = stdoutIs();
  // A platform-managed repository needs Git Credential Manager: the tool checks for it before it writes anything.
  if (flags.repo === "native") {
    const refused = fails.has("init-gcm-missing") ? GCM_SENTENCES.missing : fails.has("init-gcm-start") ? GCM_SENTENCES.noStart : gcmCheck();
    if (refused) {
      extra.gcm = refused;
      fail(refused);
    }
  }
  networkFails("init");
  needToken();
  if (fails.has("init-no-environment") && typeof flags["environment-id"] !== "string") {
    for (const print of NO_ENVIRONMENT) red(print);
    red(`Session ID: ${crypto.randomUUID()}`);
    finish(1);
  }
  if (fails.has("init-timeout") && typeof flags["environment-id"] !== "string") {
    for (const print of NO_ENVIRONMENT_TIMEOUT) red(print);
    red(`Session ID: ${crypto.randomUUID()}`);
    finish(1);
  }
  if (fails.has("init-aadsts")) fail(AADSTS_REFUSED);
  if (fails.has("init-accounts")) fail(ACCOUNTS_CACHED);
  if (fails.has("init-other-account")) {
    const held = accountsHeld();
    if (!held.active && held.accounts.length > 1) fail(accountsCached("init-other-account"));
    if (held.active !== HARNESS_ACCOUNT) fail(OTHER_ACCOUNT_REFUSED);
  }
  if (fails.has("init-creation-off") && typeof flags["environment-id"] === "string") fail(CREATION_OFF);
  if (fails.has("init")) fail("The environment is not enabled for Copilot Managed Runtime (fake, FAKE_MS_FAIL=init).");
  if (readConfig()) fail(`${CONFIG} already exists in this directory. Use a new directory or delete the existing config.`);
  const appId = crypto.randomUUID();
  const environmentId = typeof flags["environment-id"] === "string" ? flags["environment-id"] : "00000000-0000-0000-0000-00000fa4e0e1";
  writeConfig({
    appDisplayName: typeof flags["display-name"] === "string" ? flags["display-name"] : "Untitled",
    appId,
    buildEntryPoint: "index.html",
    buildPath: "dist",
    connectionReferences: {},
    environmentId,
    repoType: repoTypeOf(flags.repo),
    repositoryId: crypto.randomUUID(),
    version: "0.0",
  });
  // The real CLI provisions a platform-managed git repository and points "origin" at it; a local bare one stands in, served by the
  // stand-in Git host when the harness runs one.
  fs.mkdirSync(remotesDir, { recursive: true });
  const bare = path.join(remotesDir, `${appId}.git`);
  git(["init", "--bare", "-q", bare], remotesDir);
  // The service's repository names main its default branch (setup pushes main), so a later "app clone" checks it out (#349).
  git(["--git-dir", bare, "symbolic-ref", "HEAD", "refs/heads/main"]);
  if (!fs.existsSync(".git")) git(["init", "-q"]);
  const host = (env.FAKE_GIT_HOST || "").replace(/\/+$/, "");
  const remote = fails.has("init-remote-proxy") ? `${PROXY_ONLY_HOST}/${appId}.git` : host ? `${host}/${appId}.git` : bare;
  if (git(["remote", "get-url", "origin"]).status === 0) git(["remote", "set-url", "origin", remote]);
  else git(["remote", "add", "origin", remote]);
  if (host && env.FAKE_GIT) {
    const slash = (p) => p.split(path.sep).join("/");
    git(["config", "--unset-all", "credential.helper"]);
    git(["config", "--add", "credential.helper", ""]);
    git(["config", "--add", "credential.helper", `!"${slash(process.execPath)}" "${slash(env.FAKE_GIT)}" credential`]);
  }
  Object.assign(extra, { appId, remote, environmentId, packageJson: recordSelf() });
  finish(0, "A new platform-managed git repo will be provisioned and linked to the app.", "Configured the platform-managed git remote and credentials.", `Created ${CONFIG} for ${flags["display-name"]}.`);
}

// ---- A new computer (spec #344, ticket #349): the apps this account can update, and the download of one ----

// The apps the stand-in knows: every app "app init" registered earlier in the sandbox (read from FAKE_MS_LOG, with its last
// successful "app deploy" as its publish time, "" when never published), then the made-up ones FAKE_MS_APPS names.
function knownApps() {
  const lines = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8").split(/\r?\n/).filter(Boolean) : [];
  const entries = lines.flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const apps = [];
  for (const e of entries) {
    if (e.exit !== 0 || !e.appId || !Array.isArray(e.argv)) continue;
    const call = e.argv.filter((a) => !a.startsWith("-")).slice(0, 2).join(" ");
    if (call === "app init") {
      const at = e.argv.indexOf("--display-name");
      apps.push({ appId: e.appId, displayName: at >= 0 ? e.argv[at + 1] : "Untitled", environmentId: e.environmentId, lastDeployedTime: "", hasEditAccess: true });
    } else if (call === "app deploy") {
      const app = apps.find((a) => a.appId === e.appId);
      if (app) app.lastDeployedTime = e.at;
    }
  }
  return [...apps, ...madeUpApps()];
}

/**
 * FAKE_MS_APPS: JSON, a list of made-up apps another person shared with this account: { "name", "published" (an ISO time, or "" for
 * never published), "environmentId" (optional), "edit" (default true) }. Each gets an app id made from its name, and a repository
 * that isn't a copy of Mordecai (one file, ANOTHER-APP.md), made in FAKE_MS_REMOTES when "app clone" first asks for it.
 */
function madeUpApps() {
  let listed = [];
  try {
    listed = JSON.parse(env.FAKE_MS_APPS || "[]");
  } catch {
    process.stderr.write("mordecai-fake-ms: FAKE_MS_APPS must be JSON: a list of { name, published, environmentId, edit }.\n");
    process.exit(2);
  }
  return listed.map((app) => {
    const hex = crypto.createHash("sha256").update(String(app.name)).digest("hex");
    const appId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    return { appId, displayName: String(app.name), environmentId: app.environmentId ?? "00000000-0000-0000-0000-00000fa4e0e1", lastDeployedTime: app.published ?? "", hasEditAccess: app.edit !== false, madeUp: true };
  });
}

// What a wait past the list's time limit is: long enough that only setup's limit ends it. The stand-in is packed and installed on its own,
// so it can't import the Module: LIST_WAIT_SECONDS is setup-check.mjs's, which the installer lint holds this copy to.
const LIST_WAIT_SECONDS = 60;
const LIST_HANG_SECONDS = LIST_WAIT_SECONDS + 30;

if (verb === "app list") {
  needToken();
  if (fails.has("list")) fail("Failed to list apps: the service returned 503 Service Unavailable (fake, FAKE_MS_FAIL=list).");
  const environment = typeof flags["environment-id"] === "string" ? flags["environment-id"] : "";
  const apps = knownApps().filter((a) => (!environment || a.environmentId === environment) && (flags.permission !== "edit" || a.hasEditAccess));
  Object.assign(extra, { listed: apps.map((a) => a.appId), environmentId: environment });
  const items = apps.map((a) => ({
    appId: a.appId,
    displayName: a.displayName,
    lastDeployedTime: a.lastDeployedTime,
    playUrl: `${URL_BASE}/play/${a.appId}`,
    hasEditAccess: a.hasEditAccess,
    cloneUrl: `${(env.FAKE_GIT_HOST || "").replace(/\/+$/, "")}/${a.appId}.git`,
  }));
  if (fails.has("list-hang")) {
    // A list that never comes back in time: the call is logged now, then it waits past the limit. Should nothing end it, it prints an
    // app made up for the purpose, so a question that lists it shows the limit didn't hold.
    extra.hang = true;
    logCall(null);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LIST_HANG_SECONDS * 1000);
    process.stdout.write(`${JSON.stringify({ success: true, items: [{ appId: crypto.randomUUID(), displayName: "Listed after the time limit (fake)", lastDeployedTime: new Date().toISOString(), hasEditAccess: true }] })}\n`);
    process.exit(0);
  }
  finish(0, JSON.stringify({ success: true, items }));
}

if (verb === "app clone") {
  extra.stdout = stdoutIs();
  process.stdout.write("Checking Git Credential Manager...\n");
  const refused = gcmCheck();
  if (refused) {
    extra.gcm = refused;
    fail(refused);
  }
  needToken();
  const appId = typeof flags.app === "string" ? flags.app : "";
  const environment = typeof flags["environment-id"] === "string" ? flags["environment-id"] : "";
  const target = path.resolve(words[2] ?? appId);
  Object.assign(extra, { appId, environmentId: environment, target });
  if (fails.has("clone")) fail("Failed to clone the app's repository: the service returned 404 Not Found (fake, FAKE_MS_FAIL=clone).");
  // The real tool refuses a folder that isn't empty before it downloads anything.
  if (fs.existsSync(target) && fs.readdirSync(target).length) fail(`Target directory '${target}' already exists and is not empty.`);
  const app = knownApps().find((a) => a.appId === appId && (!environment || a.environmentId === environment));
  if (!app) fail(`App '${appId}' was not found${environment ? ` in environment '${environment}'` : ""}, or you don't have access to it.`);
  fs.mkdirSync(remotesDir, { recursive: true });
  const bare = path.join(remotesDir, `${appId}.git`);
  if (app.madeUp && !fs.existsSync(bare)) {
    // Another app's repository: one file, ANOTHER-APP.md, nothing of Mordecai.
    const seed = fs.mkdtempSync(path.join(os.tmpdir(), "fake-ms-seed-"));
    fs.writeFileSync(path.join(seed, "ANOTHER-APP.md"), `# ${app.displayName}\n\nAnother app (fake, FAKE_MS_APPS).\n`);
    git(["init", "-q", "-b", "main"], seed);
    git(["add", "-A"], seed);
    git(["-c", "user.name=Fake", "-c", "user.email=fake@contoso.example", "commit", "-q", "-m", "Another app"], seed);
    git(["init", "--bare", "-q", bare], remotesDir);
    git(["push", "-q", bare, "HEAD:refs/heads/main"], seed);
    git(["--git-dir", bare, "symbolic-ref", "HEAD", "refs/heads/main"]);
    fs.rmSync(seed, { recursive: true, force: true });
  }
  const host = (env.FAKE_GIT_HOST || "").replace(/\/+$/, "");
  const remote = host ? `${host}/${appId}.git` : bare;
  const slash = (p) => p.split(path.sep).join("/");
  const helper = host && env.FAKE_GIT ? ["-c", "credential.helper=", "-c", `credential.helper=!"${slash(process.execPath)}" "${slash(env.FAKE_GIT)}" credential`] : [];
  const cloned = spawnSync("git", [...helper, "clone", "-q", remote, target], { stdio: ["ignore", "inherit", "pipe"], encoding: "utf8" });
  if (cloned.status !== 0) fail(`Failed to clone the app's repository: ${(cloned.stderr || "").trim().split(/\r?\n/).pop() || `git exited ${cloned.status}`}`);
  // The helper goes into the clone's own Git settings, after an empty entry, exactly as "app init" writes it: the upload signs in the same way.
  if (helper.length) {
    git(["config", "--unset-all", "credential.helper"], target);
    git(["config", "--add", "credential.helper", ""], target);
    git(["config", "--add", "credential.helper", `!"${slash(process.execPath)}" "${slash(env.FAKE_GIT)}" credential`], target);
  }
  extra.remote = remote;
  finish(0, `Cloned ${app.displayName} into ${target}.`);
}

if (verb === "app add data-source") {
  extra.stdout = stdoutIs();
  needToken();
  const config = needConfig();
  const api = typeof flags.connector === "string" ? flags.connector : "";
  const name = api.replace(/^shared_/, "");
  extra.connector = name;
  if (!name) fail("--connector is required.");
  if (fails.has("data-source") || fails.has(`data-source:${name}`)) {
    fail(`The API '${api}' is blocked by your organization's data loss prevention (DLP) policy (fake, FAKE_MS_FAIL=data-source).`);
  }
  // data-source-late:<connector>: the call fails after it has changed files, so a rollback is shown against real damage.
  if (fails.has(`data-source-late:${name}`)) {
    config.connectionReferences ??= {};
    config.connectionReferences[crypto.randomUUID()] = { dataSets: {}, dataSources: [name], displayName: `${name} (half written)`, id: `/providers/Microsoft.PowerApps/apis/${api}` };
    writeConfig(config);
    const file = serviceFileOf(name);
    if (file) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      fs.writeFileSync(file, `${lines.slice(0, Math.ceil(lines.length / 2)).join("\n")}\n`);
      extra.halfWritten = file;
    }
    fail(`The API '${api}' is blocked by your organization's data loss prevention (DLP) policy (fake, FAKE_MS_FAIL=data-source-late).`);
  }
  const entries = skipEntries();
  const refusal = refuseSkip(entries, name);
  if (refusal) {
    extra.refused = refusal;
    finish(2, refusal);
  }
  // The shape the repository's own ms.config.json has, which the installers' "already connected" check reads. A connector the
  // registration already holds gets no second reference.
  config.connectionReferences ??= {};
  if (!Object.values(config.connectionReferences).some((r) => r.dataSources?.includes(name))) {
    config.connectionReferences[crypto.randomUUID()] = {
      dataSets: {},
      dataSources: [name],
      displayName: name,
      id: `/providers/Microsoft.PowerApps/apis/${api}`,
    };
  }
  writeConfig(config);
  const skippedLine = applyPolicy(name, entries);
  extra.regenerated = regenerate();
  finish(0, ...(skippedLine ? [skippedLine] : []), `Added data source '${name}' (${flags.as || "action"}).`);
}

if (verb === "app deploy") {
  needToken();
  const config = needConfig();
  const head = git(["rev-parse", "HEAD"]).stdout.trim();
  const origin = git(["remote", "get-url", "origin"]).stdout.trim();
  // The stand-in Git host's address maps back to the bare repository it serves.
  const served = /^https?:\/\/[^/]+\/([^/]+\.git)\/?$/.exec(origin);
  const remote = served ? path.join(remotesDir, served[1]) : origin;
  const pushed = remote ? git(["--git-dir", remote, "cat-file", "-e", `${head}^{commit}`]).status === 0 : false;
  const built = fs.existsSync(path.join(config.buildPath || "dist", config.buildEntryPoint || "index.html"));
  Object.assign(extra, { head, pushed, built, appId: config.appId });
  if (fails.has("deploy")) {
    fail("Deployment failed: the service returned 500 Internal Server Error (fake, FAKE_MS_FAIL=deploy).", "The app package was refused by the service (fake).");
  }
  // A Git-backed app (native or github): Microsoft builds the pushed commit, so no build folder is needed (cmr-cli 1.1.0). An app
  // registered with repo type none, or with none recorded (a registration from an earlier tool), packs a local build: it needs one.
  if (["native", "github"].includes(config.repoType)) {
    process.stdout.write("Build queued; waiting for completion...\n");
    if (fails.has("deploy-build")) {
      process.stdout.write(`${DEPLOY_BUILD_LOG.join("\n")}\n`);
      fail(`Build failed: npm run build exited with code 1 (fake, FAKE_MS_FAIL=deploy-build). Commit SHA: ${head}.`);
    }
  } else if (!built) fail(`Build output '${config.buildPath || "dist"}' not found. Run your build first.`);
  finish(0, `Deployed ${config.appDisplayName}.`, `Play URL: ${URL_BASE}/play/${config.appId}`);
}

if (verb === "app play") {
  const config = needConfig();
  if (fails.has("play")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=play).");
  // Never opens a browser; a call without --no-browser is logged so a check can flag it.
  extra.wouldOpenBrowser = flags["no-browser"] !== true;
  finish(0, `Play URL: ${URL_BASE}/play/${config.appId}`);
}

if (verb === "app share link create") {
  needToken();
  const config = needConfig();
  if (fails.has("link")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=link).");
  // The two ways a link call can lie (#295): it exits 0 and prints no web address, and it prints its share address and still exits 1.
  // link-no-url also writes one red warning line to the error stream and still exits 0: a route that said it after "Microsoft said:" would be caught.
  if (fails.has("link-no-url")) {
    red("Warning: no link was returned (FAKE_MS_FAIL=link-no-url).");
    finish(0, `Share link created for '${config.appDisplayName}'.`);
  }
  if (fails.has("link-url-fail")) {
    process.stdout.write(`Share link created for '${config.appDisplayName}'. Share URL:\n${URL_BASE}/share/${config.appId}\n`);
    red("The fake ms CLI was told to fail (FAKE_MS_FAIL=link-url-fail).");
    finish(1);
  }
  finish(0, `Share link created for '${config.appDisplayName}'. Share URL:`, `${URL_BASE}/share/${config.appId}`);
}

if (words[0] === "app" && words[1] === "share") {
  needToken();
  needConfig();
  extra.shareWith = words.slice(2).join(" ");
  if (fails.has("share")) fail("The fake ms CLI was told to fail (FAKE_MS_FAIL=share).");
  finish(0, `Shared with ${extra.shareWith}.`);
}

finish(2, `Unknown command for mordecai-fake-ms: ${argv.join(" ")}`);
