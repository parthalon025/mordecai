// The installer lint's proof of the sharing words and the link test (spec #295, ticket #297), run by tests/lint/installer.mjs in the
// gate. The setup Module (scripts/install/setup-check.mjs) decides, for all three routes, whether a share link was made (shareLink),
// what a refused share says (shareStop), what the closing words say about who can open the link (shareClosing), and the setting and
// the offer's words. The three installers call them; these fixtures hold every sentence, character for character, so a reworded one turns the
// gate red, not a Manager's inbox. Each fixture is shown on the Module's own functions, then the five commands (share-link,
// share-stop, share-offer, share-closing, share-state) are run as child processes with hostile text on standard input.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GCM_SETUP_NAMES, NODE_SETUP_NAMES } from "./installer-network.mjs";
import {
  ROUTE_WORDS,
  SHARE_LATER,
  SHARE_OFFER_BUTTON,
  SHARE_OFFER_QUESTION,
  SHARE_STATES,
  shareClosing,
  shareLink,
  shareState,
  shareStop,
} from "../../scripts/install/setup-check.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = path.join(APP, "scripts/install/setup-check.mjs");

// A link's own words: the same web address as the stand-in tool prints for the app (/play/) and for a share (/share/).
const OWN = "https://apps.example.com/play/app-1";
const SHARE = "https://apps.example.com/share/app-1";
const ESC = String.fromCharCode(27);

const BASE_LINK = "Microsoft didn't make a link for your whole organization. Mordecai is published and works for you. Your IT admin may have turned off sharing with the whole organization: that is theirs to change.";
const BASE_PEOPLE = (emails) =>
  `Sharing with ${emails} didn't work, so these people were not added. Check that each address is a work email address, typed right, and separated by commas. A guest account or an address outside your organization may be refused: that is for your IT admin to allow.`;
const PASTE = "so you can paste it into an email or chat";
const AGAIN = "Setup asks about sharing again the next time you update Mordecai.";

export const EMAILS = "ana@example.com,ben@example.com";
export const STATES = ["link", "people", "just-me", "failed", "update", "update-people", "update-failed"];
// The sentence before the link and the paragraph after it, per state (no promise is made for an icon: spec #295).
export const CLOSING_WORDS = (emails) => ({
  link: { before: `Its link is copied, ${PASTE}:`, after: "" },
  people: { before: `Its link is copied. Only you and the people you shared it with (${emails}) can open it:`, after: "" },
  "just-me": { before: "Its link is copied. Only you can open it for now:", after: 'To let others open it later, see "Share it later" in INSTALL.md.' },
  failed: { before: "Its link is copied. Only you can open it for now, because sharing didn't work:", after: AGAIN },
  update: { before: "Its link is copied. It opens for you and for anyone who already has access:", after: "" },
  "update-people": { before: `Its link is copied. It opens for you, for ${emails} and for anyone who already has access:`, after: "" },
  "update-failed": { before: "Its link is copied. It opens for you and for anyone who already has access:", after: `Sharing didn't work this time. ${AGAIN}` },
});

// What a Manager or Microsoft can put into a line: every character a command interpreter reads, an accent, a quote of each kind.
const HOSTILE_ADDRESS = "a&b%PATH%^c|d$HOME`tick`'single\"double\\back@example.com";
const HOSTILE_SAID = "Zoë said: refusé & 100% | ^ $HOME `date` 'a' \"b\" \\ end";

const ASCII = { test: (text) => [...text].every((c) => c === "\n" || (c >= " " && c <= "~")) };
// A route key's details sentence: the window phrase as ROUTE_WORDS has it, its first letter a capital, then "shows the details.".
const detailsFor = (route) => (route === "node" ? "" : `\n\nThe ${ROUTE_WORDS[route].replace(/^the /, "")} shows the details.`);

export function sharingFailures({ codeLines, readGuide, read, files }) {
  const failures = [];
  let fixtures = 0;
  const same = (what, got, want) => {
    fixtures++;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  const holds = (what, ok, detail) => {
    fixtures++;
    if (!ok) failures.push(`self-test: ${what}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  };

  // ---- shareLink: a link counts as made only when the tool exited 0 and printed a web address that is not the app's own ----
  for (const [what, output, code, own, want] of [
    ["exit 0 with a share address", `Share link created. Share URL:\n${SHARE}\n`, 0, OWN, SHARE],
    ["exit 0 with no address", "Share link created, but there is nothing to show.\n", 0, OWN, ""],
    ["exit 0 and nothing printed", "", 0, OWN, ""],
    ["exit 1 with an address", `Share URL:\n${SHARE}\n`, 1, OWN, ""],
    ["exit 2 with an address", `${SHARE}\n`, 2, OWN, ""],
    ["exit 0 with only the app's own link", `Play URL: ${OWN}\n`, 0, OWN, ""],
    ["exit 0 with only the app's own link and one trailing slash printed", `Play URL: ${OWN}/\n`, 0, OWN, ""],
    ["exit 0 with only the app's own link and one trailing slash given", `Play URL: ${OWN}\n`, 0, `${OWN}/`, ""],
    ["the app's own link first and a share address after it", `Play URL: ${OWN}\nShare URL: ${SHARE}\n`, 0, OWN, SHARE],
    ["a share address first and the app's own link after it (the first wins)", `Share URL: ${SHARE}\nPlay URL: ${OWN}\n`, 0, OWN, SHARE],
    ["two share addresses (the first wins)", `${SHARE}\nhttps://apps.example.com/share/other\n`, 0, OWN, SHARE],
    ["an app link that only starts like the share address", `${OWN}-extra\n`, 0, OWN, `${OWN}-extra`],
    ["an empty app link accepts any address", `Play URL: ${OWN}\n`, 0, "", OWN],
    ["colour codes around the address", `Share URL: ${ESC}[36m${SHARE}${ESC}[39m\n`, 0, OWN, SHARE],
    ["CRLF around the address", `Share link created. Share URL:\r\n${SHARE}\r\n`, 0, OWN, SHARE],
    ["an address in quotes and angle brackets", `link "${SHARE}" and <${SHARE}>\n`, 0, OWN, SHARE],
    ["a bare web address that is not https", "http://apps.example.com/share/app-1\n", 0, OWN, ""],
  ]) same(`shareLink: ${what}`, shareLink(output, code, own), want);

  // ---- shareStop: the stop for a refused link and for a refused share with named people ----
  for (const route of ["ps", "node", "mac"]) {
    for (const said of ["", "Boom: not allowed (code 7)", HOSTILE_SAID]) {
      const block = said ? `\n\nMicrosoft said: ${said}` : "";
      same(`shareStop link ${route}${said ? " with a Microsoft line" : ""}`, shareStop("link", said, "", route), `${BASE_LINK}${block}${detailsFor(route)}`);
      same(`shareStop people ${route}${said ? " with a Microsoft line" : ""}`, shareStop("people", said, EMAILS, route), `${BASE_PEOPLE(EMAILS)}${block}${detailsFor(route)}`);
    }
  }
  same("shareStop link ps, exact text", shareStop("link", "Boom", "", "ps"), `${BASE_LINK}\n\nMicrosoft said: Boom\n\nThe black window shows the details.`);
  same("shareStop link mac, exact text", shareStop("link", "Boom", "", "mac"), `${BASE_LINK}\n\nMicrosoft said: Boom\n\nThe Terminal window shows the details.`);
  same("shareStop people node, exact text", shareStop("people", "Boom", EMAILS, "node"), `${BASE_PEOPLE(EMAILS)}\n\nMicrosoft said: Boom`);
  holds("shareStop link names no address, whatever is passed", !/@|example\.com/.test(shareStop("link", "", EMAILS, "ps")), shareStop("link", "", EMAILS, "ps"));
  holds("shareStop: 'Microsoft said:' only when a line was given", ["link", "people"].every((kind) => ["ps", "node", "mac"].every((route) => !shareStop(kind, "", EMAILS, route).includes("Microsoft said:") && shareStop(kind, "x", EMAILS, route).includes("Microsoft said: x"))));
  holds("shareStop: the node route has no 'shows the details' sentence", ["link", "people"].every((kind) => !shareStop(kind, "x", EMAILS, "node").includes("shows the details")));
  holds("shareStop: the window phrase of ps and mac is ROUTE_WORDS's", ["ps", "mac"].every((route) => shareStop("link", "", "", route).endsWith(`The ${ROUTE_WORDS[route].replace(/^the /, "")} shows the details.`)));
  holds("shareStop: an unknown kind or route is refused", ["kind", "route"].every((what) => {
    try {
      shareStop(what === "kind" ? "other" : "link", "", "", what === "route" ? "other" : "ps");
      return false;
    } catch {
      return true;
    }
  }));

  // ---- shareClosing: the sentence before the link and the paragraph after it, per state ----
  for (const state of STATES) {
    const want = CLOSING_WORDS(EMAILS)[state];
    same(`shareClosing ${state} with a link`, shareClosing(state, EMAILS, true), want);
    // With no link at all setup says nothing about one, and the paragraph after it still appears.
    same(`shareClosing ${state} with no link`, shareClosing(state, EMAILS, false), { before: "", after: want.after });
  }
  holds("shareClosing: no update state says 'Only you'", ["update", "update-people", "update-failed"].every((state) => !/only you/i.test(shareClosing(state, EMAILS, true).before + shareClosing(state, EMAILS, true).after)));
  holds("shareClosing: the first-install states that are not 'link' say 'Only you'", ["people", "just-me", "failed"].every((state) => shareClosing(state, EMAILS, true).before.includes("Only you")));
  holds("shareClosing: an unknown state is refused", (() => {
    try {
      shareClosing("other", "", true);
      return false;
    } catch {
      return true;
    }
  })());

  // ---- shareState: the state of a run from what it did (the one mapping the three routes share) ----
  same("the Module's sharing states are the fixtures' states", SHARE_STATES, STATES);
  for (const [what, facts, want] of [
    ["a link made", { linkMade: true }, "link"],
    ["a link made on an update", { linkMade: true, update: true }, "link"],
    ["a link made and a refusal after it (the link wins)", { linkMade: true, failed: true }, "link"],
    ["people shared with", { sharedWith: EMAILS }, "people"],
    ["people shared with on an update", { sharedWith: EMAILS, update: true }, "update-people"],
    ["people shared with after a refusal (the people win)", { sharedWith: EMAILS, failed: true }, "people"],
    ["a refused share", { failed: true }, "failed"],
    ["a refused share on an update", { failed: true, update: true }, "update-failed"],
    ["nothing shared on a first install", {}, "just-me"],
    ["nothing shared on an update", { update: true }, "update"],
  ]) same(`shareState: ${what}`, shareState(facts), want);
  same("shareState: every state of the Module is reachable", [...new Set([true, false].flatMap((linkMade) => ["", EMAILS].flatMap((sharedWith) => [true, false].flatMap((failed) => [true, false].map((update) => shareState({ linkMade, sharedWith, failed, update }))))))].sort(), [...SHARE_STATES].sort());

  // ---- Properties of the Module's own words ----
  const everything = [];
  for (const route of ["ps", "node", "mac"]) for (const said of ["", "x"]) for (const kind of ["link", "people"]) everything.push(shareStop(kind, said, EMAILS, route));
  for (const state of STATES) for (const hasLink of [true, false]) everything.push(...Object.values(shareClosing(state, EMAILS, hasLink)));
  everything.push(SHARE_LATER, SHARE_OFFER_QUESTION, SHARE_OFFER_BUTTON);
  holds("the Module's own sharing words are plain ASCII", everything.every((text) => ASCII.test(text)), everything.find((text) => !ASCII.test(text)));
  holds("no sharing word names an `ms app` command line", everything.every((text) => !/\bms app\b/i.test(text)), everything.find((text) => /\bms app\b/i.test(text)));
  const withPaste = STATES.filter((state) => shareClosing(state, EMAILS, true).before.includes(PASTE) || shareClosing(state, EMAILS, true).after.includes(PASTE));
  same(`"${PASTE}" appears in the link state only`, withPaste, ["link"]);
  holds(`"${PASTE}" appears in no stop`, everything.filter((text) => text.includes(PASTE)).length === 1, everything.filter((text) => text.includes(PASTE)));
  same("the setting's name", SHARE_LATER, "share-later");
  same("the offer's question", SHARE_OFFER_QUESTION, "Share it with specific people instead?");
  same("the offer's button", SHARE_OFFER_BUTTON, "Share with people");
  // A Microsoft line with an accent, and the typed addresses with every character a shell reads, come out unchanged.
  holds("an accented Microsoft line comes out unchanged", shareStop("link", HOSTILE_SAID, "", "ps").includes(`Microsoft said: ${HOSTILE_SAID}`));
  holds("hostile typed addresses come out unchanged", shareStop("people", "", HOSTILE_ADDRESS, "ps").includes(`Sharing with ${HOSTILE_ADDRESS} didn't work`) && shareClosing("people", HOSTILE_ADDRESS, true).before.includes(`(${HOSTILE_ADDRESS})`));

  // ---- The five commands, run as child processes ----
  // Everything on the command line is a fixed word or digits; whatever a Manager or Microsoft typed travels on standard input.
  const run = (args, input = "") => {
    holds(`the command line is only fixed words and digits (${args.join(" ")})`, args.every((word) => /^[A-Za-z0-9-]+$/.test(word)), args);
    return spawnSync(process.execPath, [CHECK, ...args], { input, encoding: "utf8" });
  };
  const ok = (what, result, text) => same(`${what}: exit and output`, { status: result.status, stdout: result.stdout }, { status: 0, stdout: text ? `${text}\n` : "" });
  // share-link <exit-code>: the app's own link on line 1, the call's output after it.
  ok("share-link 0 with a share address", run(["share-link", "0"], `${OWN}\nPlay URL: ${OWN}\nShare URL: ${SHARE}\n`), SHARE);
  same("share-link 0 with no address: nothing, exit 1", ((r) => ({ status: r.status, stdout: r.stdout }))(run(["share-link", "0"], `${OWN}\nnothing here\n`)), { status: 1, stdout: "" });
  same("share-link 1 with an address: nothing, exit 1", ((r) => ({ status: r.status, stdout: r.stdout }))(run(["share-link", "1"], `${OWN}\n${SHARE}\n`)), { status: 1, stdout: "" });
  ok("share-link with an empty first line (the app's link was not read)", run(["share-link", "0"], `\n${OWN}\n`), OWN);
  ok("share-link with CRLF and colour codes", run(["share-link", "0"], `${OWN}\r\nShare URL: ${ESC}[36m${SHARE}${ESC}[39m\r\n`), SHARE);
  same("share-link without an exit code is usage, exit 2", run(["share-link"], `${OWN}\n${SHARE}\n`).status, 2);
  same("share-link with a word for an exit code is usage, exit 2", run(["share-link", "zero"], `${OWN}\n${SHARE}\n`).status, 2);
  // share-stop <kind> <route>: the typed addresses on line 1, Microsoft's line on line 2.
  for (const route of ["ps", "node", "mac"]) {
    ok(`share-stop link ${route} with hostile text`, run(["share-stop", "link", route], `${HOSTILE_ADDRESS}\n${HOSTILE_SAID}\n`), shareStop("link", HOSTILE_SAID, HOSTILE_ADDRESS, route));
    ok(`share-stop people ${route} with hostile text`, run(["share-stop", "people", route], `${HOSTILE_ADDRESS}\n${HOSTILE_SAID}\n`), shareStop("people", HOSTILE_SAID, HOSTILE_ADDRESS, route));
    ok(`share-stop people ${route} with CRLF and no Microsoft line`, run(["share-stop", "people", route], `${EMAILS}\r\n`), shareStop("people", "", EMAILS, route));
  }
  ok("share-stop link with nothing on standard input", run(["share-stop", "link", "ps"], ""), shareStop("link", "", "", "ps"));
  same("share-stop with an unknown kind is usage, exit 2", run(["share-stop", "other", "ps"], "\n").status, 2);
  same("share-stop with an unknown route is usage, exit 2", run(["share-stop", "link", "other"], "\n").status, 2);
  // share-offer: the question on line 1, the button on line 2.
  ok("share-offer", run(["share-offer"]), `${SHARE_OFFER_QUESTION}\n${SHARE_OFFER_BUTTON}`);
  // share-closing <state> <has-link> <before|after>: the typed addresses on line 1.
  for (const state of STATES) {
    for (const [hasLink, word] of [[true, "1"], [false, "0"]]) {
      for (const part of ["before", "after"]) {
        ok(`share-closing ${state} ${word} ${part}`, run(["share-closing", state, word, part], `${HOSTILE_ADDRESS}\n`), shareClosing(state, HOSTILE_ADDRESS, hasLink)[part]);
      }
    }
  }
  same("share-closing with an unknown state is usage, exit 2", run(["share-closing", "other", "1", "before"], "\n").status, 2);
  same("share-closing with an unknown part is usage, exit 2", run(["share-closing", "link", "1", "middle"], "\n").status, 2);
  same("share-closing with an unknown has-link is usage, exit 2", run(["share-closing", "link", "maybe", "before"], "\n").status, 2);
  // share-state <made|none> <people|none> <failed|ok> <first|update>: the facts of the run, no standard input.
  for (const [made, people, failed, when] of [["made", "none", "ok", "first"], ["none", "people", "ok", "update"], ["none", "none", "failed", "first"], ["none", "none", "failed", "update"], ["none", "none", "ok", "update"], ["none", "none", "ok", "first"]]) {
    ok(`share-state ${made} ${people} ${failed} ${when}`, run(["share-state", made, people, failed, when]), shareState({ linkMade: made === "made", sharedWith: people === "people" ? EMAILS : "", failed: failed === "failed", update: when === "update" }));
  }
  same("share-state with an unknown word is usage, exit 2", run(["share-state", "made", "none", "ok", "later"]).status, 2);
  same("share-state with too few words is usage, exit 2", run(["share-state", "made"]).status, 2);

  // ---- The rules of ticket #303: each is red on its fixture, and green on the real tree ----
  const problemsCount = (what, problems, want) => same(what, problems.length, want);
  const PS = "scripts/install/install-windows.ps1";
  const MJS = "scripts/install/install-windows.mjs";
  const MAC = "scripts/install/install-mac.sh";
  const CMD = "Uninstall-Mordecai.cmd";
  const toolWords = (rel, text) => toolWordsProblems(rel, text, codeLines);
  // No installer file's words name the setup tool's command line.
  problemsCount("the old advice in a PowerShell string", toolWords(PS, `Show-Message "you can share later with: ms app share their@email"\r\n`), 1);
  problemsCount("the old advice in a Node.js template", toolWords(MJS, "say(`you can share later with: ms app share ${emails}`);\n"), 1);
  problemsCount("the old advice in a bash echo", toolWords(MAC, 'echo "you can share later with: ms app share their@email"\n'), 1);
  problemsCount("the old advice in a Command Prompt echo", toolWords(CMD, "echo you can share later with: ms app share their@email\r\n"), 1);
  problemsCount("the old advice with two spaces", toolWords(PS, `$m = "run ms  app share x"\r\n`), 1);
  problemsCount("a PowerShell tool call", toolWords(PS, 'Invoke-Ms app share "$emails"\r\n'), 0);
  problemsCount("a Node.js tool call", toolWords(MJS, 'const r = ms("app", "share", emails);\n'), 0);
  problemsCount("a Node.js tool read", toolWords(MJS, 'const r = ms.read("app", "share", emails);\n'), 0);
  problemsCount("a Mac tool call", toolWords(MAC, 'ms_call app share "$EMAILS"\n'), 0);
  problemsCount("a Mac tool call with a retry", toolWords(MAC, 'ms_with_retry app share "$EMAILS"\n'), 0);
  problemsCount("a PowerShell comment that names a command", toolWords(PS, "# you can share later with: ms app share their@email\r\n"), 0);
  problemsCount("a Node.js comment that names a command", toolWords(MJS, "// the old advice was ms app share their@email\n"), 0);
  problemsCount("a bash comment that names a command", toolWords(MAC, "# the old advice was ms app share their@email\n"), 0);
  problemsCount("a Command Prompt comment that names a command", toolWords(CMD, "rem the old advice was ms app share their@email\r\n"), 0);
  problemsCount("a real call and the old advice on two lines", toolWords(PS, `Invoke-Ms app share "$emails"\r\nShow-Message "try ms app share $emails"\r\n`), 1);

  // No installer decides the closing state or writes the setting with a line break.
  const stateBytes = (rel, text) => stateAndBytesProblems(rel, text, codeLines);
  problemsCount("a state named in PowerShell", stateBytes(PS, "$s = if ($x) { 'update-people' } else { 'people' }\r\n"), 1);
  problemsCount("a state named in Node.js", stateBytes(MJS, 'const s = x ? "update-failed" : "failed";\n'), 1);
  problemsCount("a state named in bash", stateBytes(MAC, "SHARE_STATE=just-me\n"), 1);
  problemsCount("a state named only in a comment", stateBytes(PS, "# update-people is the Module's\r\n"), 0);
  problemsCount("the setting written with CRLF in PowerShell", stateBytes(PS, 'Write-Setting \'share-later\' "yes`r`n"\r\n'), 1);
  problemsCount("the setting written with a line break in Node.js", stateBytes(MJS, 'fs.writeFileSync(shareLaterFile, "yes\\r\\n");\n'), 1);
  problemsCount("the setting written with a line break in bash", stateBytes(MAC, "printf 'yes\\n' > \"$SHARE_LATER_FILE\"\n"), 1);
  problemsCount("the setting written bare in PowerShell", stateBytes(PS, "Write-Setting 'share-later' 'yes'\r\n"), 0);
  problemsCount("the setting written bare in Node.js", stateBytes(MJS, 'fs.writeFileSync(shareLaterFile, "yes");\n'), 0);
  problemsCount("the setting written bare in bash", stateBytes(MAC, "printf 'yes' > \"$SHARE_LATER_FILE\"\n"), 0);

  // The sentence "Its link is copied" is in the Module and in no installer.
  const linkOf = (files) => linkSentenceProblems(files, codeLines);
  const MODULE_WITH = `const S = "${LINK_SENTENCE}. It opens for you";\n`;
  problemsCount("an installer holding the link sentence (PowerShell)", linkOf({ [MODULE_REL]: MODULE_WITH, [PS]: `Show-Message "Its link is copied, so you can paste it"\r\n` }), 1);
  problemsCount("an installer holding the link sentence (Node.js)", linkOf({ [MODULE_REL]: MODULE_WITH, [MJS]: 'say("Its link is copied.");\n' }), 1);
  problemsCount("an installer holding the link sentence (Mac)", linkOf({ [MODULE_REL]: MODULE_WITH, [MAC]: 'echo "Its link is copied."\n' }), 1);
  problemsCount("an installer's comment that names the sentence", linkOf({ [MODULE_REL]: MODULE_WITH, [PS]: "# Its link is copied is the Module's\r\n" }), 0);
  problemsCount("the Module holding the sentence, installers without it", linkOf({ [MODULE_REL]: MODULE_WITH, [PS]: "$x = 1\r\n", [MJS]: "const x = 1;\n", [MAC]: "x=1\n" }), 0);
  problemsCount("a Module that lost the sentence", linkOf({ [MODULE_REL]: "const S = 1;\n", [PS]: "$x = 1\r\n" }), 1);

  // The setting name is in all three installers, both uninstallers' lists and INSTALL.md, whose heading the closing words point to.
  const installers = { [PS]: "$ShareLaterFile = Join-Path $Tools 'share-later'\r\n", [MJS]: "const shareLaterFile = path.join(tools, SHARE_LATER);\n", [MAC]: 'SHARE_LATER_FILE="$TOOLS/share-later"\n' };
  const uninstallerText = (over = {}) => ({
    windows: 'set SETUP_FILES="app-dir" "gestalt" "share-later" "Update Mordecai.cmd"\r\nset SETUP_FOLDERS="node_modules"\r\n',
    mac: 'SETUP_FILES=(app-dir gestalt share-later "Update Mordecai.command" node_modules)\n',
    ...over,
  });
  const guideText = (over = {}) => ["# Guide", "", "## The quickest way", "", "Double-click it.", "", "## The easy way: double-click the installer", "", "Follow the dialogs.", "", "## Share it later", "", "Write `yes` into the `share-later` setting.", "", "## Step 8: Share it", "", "```bash", "ms app share a@b.c", "```", "", ...(over.tail ?? [])].join("\n");
  const later = (over = {}) => shareLaterProblems({ installers, uninstallers: uninstallerText(), guide: readGuide(guideText()), codeLines, ...over });
  problemsCount("the setting named everywhere", later(), 0);
  problemsCount("the setting missing from the PowerShell installer", later({ installers: { ...installers, [PS]: "$x = 1\r\n" } }), 1);
  problemsCount("the setting missing from the Node.js installer", later({ installers: { ...installers, [MJS]: "const x = 1;\n" } }), 1);
  problemsCount("the setting missing from the Mac installer", later({ installers: { ...installers, [MAC]: "x=1\n" } }), 1);
  problemsCount("the setting only in a comment of an installer", later({ installers: { ...installers, [PS]: "# share-later\r\n" } }), 1);
  problemsCount("the setting missing from the Windows uninstaller's list", later({ uninstallers: uninstallerText({ windows: 'set SETUP_FILES="app-dir" "gestalt"\r\n' }) }), 1);
  problemsCount("the setting missing from the Mac uninstaller's list", later({ uninstallers: uninstallerText({ mac: "SETUP_FILES=(app-dir gestalt)\n" }) }), 1);
  problemsCount("the setting missing from the guide's section", later({ guide: readGuide(guideText().replace("`share-later` setting", "setting")) }), 1);
  problemsCount("no 'Share it later' heading", later({ guide: readGuide(guideText().replace("## Share it later", "## Share it afterwards")) }), 1);
  problemsCount("the heading only mentioned, not a heading", later({ guide: readGuide(guideText().replace("## Share it later", "Share it later")) }), 1);

  // The guide's quick-way text tells no Manager to type a bare tool command; Step 8's by-hand commands are the guide's.
  problemsCount("a guide whose by-hand step holds the command", guideCommandProblems(readGuide(guideText())), 0);
  problemsCount("a command in the quickest way", guideCommandProblems(readGuide(guideText().replace("Double-click it.", "Then type ms app share a@b.c"))), 1);
  problemsCount("a command in the Share it later section", guideCommandProblems(readGuide(guideText().replace("Write `yes`", "Type `ms app share a@b.c` or write `yes`"))), 1);
  problemsCount("a guide missing a quick-way section", guideCommandProblems(readGuide(guideText().replace("## The quickest way", "## Another way"))), 1);

  // Every name of the table of settings is in the list of each uninstaller of its platforms.
  const TABLE = [{ name: "gestalt", platform: "both" }, { name: "Update Mordecai.cmd", platform: "windows" }, { name: "Update Mordecai.command", platform: "mac" }];
  const lists = (over = {}) => ({ windows: 'set SETUP_FILES="gestalt" "Update Mordecai.cmd"\r\n', mac: 'SETUP_FILES=(gestalt "Update Mordecai.command")\n', ...over });
  problemsCount("a table with every name in its platforms' lists; a one-platform name absent from the other platform's list passes", settingsUninstallProblems(lists(), TABLE), 0);
  problemsCount("a both name missing from the Windows list", settingsUninstallProblems(lists({ windows: 'set SETUP_FILES="Update Mordecai.cmd"\r\n' }), TABLE), 1);
  problemsCount("a both name missing from the Mac list", settingsUninstallProblems(lists({ mac: 'SETUP_FILES=("Update Mordecai.command")\n' }), TABLE), 1);
  problemsCount("a Windows-only name missing from the Windows list", settingsUninstallProblems(lists({ windows: 'set SETUP_FILES="gestalt"\r\n' }), TABLE), 1);
  problemsCount("a Mac-only name missing from the Mac list", settingsUninstallProblems(lists({ mac: "SETUP_FILES=(gestalt)\n" }), TABLE), 1);
  problemsCount("a Windows name in SETUP_FOLDERS", settingsUninstallProblems(lists({ windows: 'set SETUP_FILES="gestalt"\r\nset SETUP_FOLDERS="Update Mordecai.cmd"\r\n' }), TABLE), 0);
  problemsCount("a new setting added to the table but to no list", settingsUninstallProblems(lists(), [...TABLE, { name: "newest", platform: "both" }]), 2);
  holds("the table names share-later for both platforms", SETUP_SETTINGS.some((entry) => entry.name === SHARE_LATER && entry.platform === "both"));
  holds("every platform of the table is windows, mac or both", SETUP_SETTINGS.every((entry) => ["windows", "mac", "both"].includes(entry.platform)));

  // The rules on the real tree.
  const realProblems = sharingRuleProblems({ read, files, codeLines, guide: readGuide(read("INSTALL.md")) });
  for (const problem of realProblems) failures.push(problem);

  sharingFailures.fixtures = fixtures;
  return failures;
}

// ---- The rules that keep the sharing fix fixed (spec #295, ticket #303) ----
// What the three routes say about sharing lives in the Module. These rules read the real tree (the installers, the two uninstallers and
// INSTALL.md); each is shown red on a fixture first (sharingFailures above): no installer's words for a Manager name the setup tool's
// command line, the link sentence is the Module's alone, the `share-later` setting is named everywhere it must be, and every name of the
// table of setup-folder settings is in the list of each uninstaller of its platforms.
export const MODULE_REL = "scripts/install/setup-check.mjs";
export const INSTALLER_RELS = ["scripts/install/install-windows.ps1", "scripts/install/install-windows.mjs", "scripts/install/install-mac.sh"];
export const UNINSTALLER_RELS = { windows: "Uninstall-Mordecai.cmd", mac: "scripts/install/uninstall-mac.sh" };
export const SHARE_LATER_HEADING = "Share it later";
// The guide's quick-way text: the sections a Manager follows without a command line tool (Step 8's by-hand commands are the guide's).
export const QUICK_WAY_HEADINGS = ["The quickest way", "The easy way: double-click the installer", SHARE_LATER_HEADING];
export const LINK_SENTENCE = "Its link is copied";

// The table of setup-folder settings: every name the installers write into the setup folder that the uninstallers' lists carry (the files,
// the Node.js and Git Credential Manager fallbacks' names and node_modules too), with the platforms that write it (windows, mac or both).
// Each name must be in the list of every uninstaller of its platforms, so the next setting cannot strand an uninstall (docs/adr/0016's
// amendment). A new name joins this table in the change that first writes it.
export const SETUP_SETTINGS = [
  { name: "app-dir", platform: "both" },
  { name: "installed-version", platform: "both" },
  { name: "repo", platform: "both" },
  { name: "branch", platform: "both" },
  { name: "gestalt", platform: "both" },
  { name: "check-updates", platform: "both" },
  { name: SHARE_LATER, platform: "both" },
  { name: "package.json", platform: "both" },
  { name: "package-lock.json", platform: "both" },
  { name: "ms-error.txt", platform: "both" },
  { name: "Update Mordecai.cmd", platform: "windows" },
  { name: "Uninstall Mordecai.cmd", platform: "windows" },
  { name: "check-update.ps1", platform: "windows" },
  { name: "npm-error.txt", platform: "windows" },
  { name: "git-error.txt", platform: "windows" },
  { name: "Update Mordecai.command", platform: "mac" },
  { name: "Uninstall Mordecai.command", platform: "mac" },
  { name: "check-update.sh", platform: "mac" },
  { name: "node_modules", platform: "both" },
  { name: "node-version", platform: "windows" },
  { name: "node", platform: "windows" },
  { name: "node-unpack", platform: "windows" },
  { name: "node-download.zip", platform: "windows" },
  // The Mac's own Git Credential Manager and Node.js: the names the Mac installer's fetch calls use (installer-network.mjs), so the lists can't drift.
  ...GCM_SETUP_NAMES.map((name) => ({ name, platform: "mac" })),
  ...NODE_SETUP_NAMES.map((name) => ({ name, platform: "mac" })),
];

const quoted = (list) => (list.match(/"[^"]*"|\S+/g) ?? []).map((w) => w.replace(/^"(.*)"$/, "$1"));
/** The names an uninstaller removes from the setup folder: the Windows one's `set SETUP_FILES=` and `set SETUP_FOLDERS=` lines, the Mac one's `SETUP_FILES=(...)`. */
export function uninstallerNames(platform, text) {
  const body = String(text).replace(/\r\n/g, "\n");
  if (platform === "windows") return [...body.matchAll(/^set SETUP_(?:FILES|FOLDERS)=(.*)$/gim)].flatMap((m) => quoted(m[1]));
  return quoted(/^SETUP_FILES=\(([^)]*)\)/m.exec(body)?.[1] ?? "");
}

/** The names of the table that an uninstaller of their platform lacks in its list, as one problem each. `uninstallers` is { windows: text, mac: text }. */
export function settingsUninstallProblems(uninstallers, table = SETUP_SETTINGS, rels = UNINSTALLER_RELS) {
  const problems = [];
  for (const platform of ["windows", "mac"]) {
    const have = uninstallerNames(platform, uninstallers[platform] ?? "");
    for (const { name } of table.filter((entry) => entry.platform === "both" || entry.platform === platform)) {
      if (!have.includes(name)) problems.push(`${rels[platform]}: its list of setup-folder files lacks ${name}; the uninstaller would leave it behind (SETUP_SETTINGS in tests/lint/installer-sharing.mjs, docs/adr/0016).`);
    }
  }
  return problems;
}

// The setup tool's command line as a Manager would be told to type it. Case matters: the real calls are Invoke-Ms, ms(...), ms.read(...),
// ms_call, ms_with_retry and ms_read, none of which is a lowercase `ms` word followed by a space and app.
const BARE_TOOL_COMMAND = /(?<![\w.-])ms\s+app\b/;
/** The code lines of an installer file whose words name the setup tool's command line (`ms app ...`). Comments and the real tool calls are not words for a Manager. */
export function toolWordsProblems(rel, text, codeLines) {
  return codeLines(rel, text)
    .filter(({ line }) => BARE_TOOL_COMMAND.test(line))
    .map(({ n }) => `${rel}:${n}: a word for a Manager names the setup tool's command line (ms app ...); setup installs the tool in its own folder, so a Manager who types it gets "not recognized". Say what to do in words, or point to INSTALL.md.`);
}

/** The sentence "Its link is copied" is the Module's alone: no code line of an installer holds it, and the Module holds it. `files` is { rel: text }. */
export function linkSentenceProblems(files, codeLines, module = MODULE_REL) {
  const problems = [];
  for (const [rel, text] of Object.entries(files)) {
    const holders = codeLines(rel, text).filter(({ line }) => line.includes(LINK_SENTENCE));
    if (rel === module) {
      if (!holders.length) problems.push(`${rel}: the Module holds no "${LINK_SENTENCE}" sentence; every route's closing words come from it.`);
    } else for (const { n } of holders) problems.push(`${rel}:${n}: holds "${LINK_SENTENCE}"; that sentence lives in the Module (${module}), which says it for every route.`);
  }
  return problems;
}

// The two ways an installer can drift from the Module: deciding the closing state itself (it names a state only the Module's shareState
// picks), and writing the `share-later` setting with a line break (the setup folder's settings are one trimmed line, no newline at the end).
export const STATE_WORDS = /(?<![\w-])(?:update-people|update-failed|just-me)(?![\w-])/;
export const SETTING_BREAK = /["']yes(?:`r`n|`n|\\r\\n|\\n)["']/;
/** The code lines of an installer that decide the closing state (a state word only the Module's shareState picks) or write `yes` with a line break. */
export function stateAndBytesProblems(rel, text, codeLines) {
  const problems = [];
  for (const { n, line } of codeLines(rel, text)) {
    if (STATE_WORDS.test(line)) problems.push(`${rel}:${n}: names a closing state itself; the Module's shareState decides it from what the run did (setup-check.mjs share-state).`);
    if (SETTING_BREAK.test(line)) problems.push(`${rel}:${n}: writes yes with a line break; the settings in the setup folder are one trimmed line with no newline at the end (docs/adr/0016).`);
  }
  return problems;
}

/** The blocks of INSTALL.md under a heading (the heading's own block and those after it, up to the next heading), from the guide reader's blocks; null when there is no such heading. */
export function guideSection(guide, heading) {
  const isHeading = (block) => /^#{1,6}\s/.test(block.text);
  const at = guide.blocks.findIndex((block) => isHeading(block) && block.text.split("\n")[0].replace(/^#{1,6}\s+/, "").trim() === heading);
  if (at < 0) return null;
  const rest = guide.blocks.slice(at + 1);
  const end = rest.findIndex(isHeading);
  return [guide.blocks[at], ...(end < 0 ? rest : rest.slice(0, end))];
}

/** The quick-way text of the guide tells a Manager to type no bare tool command: no `ms app ...` in those sections. */
export function guideCommandProblems(guide, headings = QUICK_WAY_HEADINGS) {
  const problems = [];
  for (const heading of headings) {
    const section = guideSection(guide, heading);
    if (!section) problems.push(`INSTALL.md: has no section headed "${heading}".`);
    else for (const block of section) if (BARE_TOOL_COMMAND.test(block.text)) problems.push(`INSTALL.md:${block.line}: the section "${heading}" tells a Manager to type a bare tool command (ms app ...); the quickest way installs no such command (Step 8's are for the by-hand guide).`);
  }
  return problems;
}

/**
 * The `share-later` setting is named in all three installers (a code line holds the name, or the Module's SHARE_LATER constant), in both
 * uninstallers' lists, and in INSTALL.md under a heading "Share it later", which the closing words point to.
 * `installers` is { rel: text }, `uninstallers` { windows: text, mac: text }, `guide` what readGuide returned.
 */
export function shareLaterProblems({ installers, uninstallers, guide, codeLines, rels = UNINSTALLER_RELS }) {
  const problems = [];
  for (const [rel, text] of Object.entries(installers)) {
    if (!codeLines(rel, text).some(({ line }) => line.includes(SHARE_LATER) || /\bSHARE_LATER\b/.test(line))) problems.push(`${rel}: never names the setting ${SHARE_LATER}; each route reads and writes it (spec #295).`);
  }
  for (const platform of ["windows", "mac"]) {
    if (!uninstallerNames(platform, uninstallers[platform] ?? "").includes(SHARE_LATER)) problems.push(`${rels[platform]}: its list of setup-folder files lacks ${SHARE_LATER}; uninstalling after a refused share would leave the folder.`);
  }
  const section = guideSection(guide, SHARE_LATER_HEADING);
  if (!section) problems.push(`INSTALL.md: has no section headed "${SHARE_LATER_HEADING}"; the closing words point to it.`);
  else if (!section.some((block) => block.text.includes(SHARE_LATER))) problems.push(`INSTALL.md:${section[0].line}: the section "${SHARE_LATER_HEADING}" never names the setting ${SHARE_LATER}.`);
  const pointed = /see "([^"]+)" in INSTALL\.md/.exec(shareClosing("just-me", "", true).after)?.[1];
  if (pointed !== SHARE_LATER_HEADING) problems.push(`the closing words (setup-check.mjs shareClosing just-me) point to ${JSON.stringify(pointed)}, not to the heading "${SHARE_LATER_HEADING}" of INSTALL.md.`);
  return problems;
}

/** Every rule of this ticket on the real tree: `read(rel)` returns a file's text, `files` is the installer lint's list of installer files, `guide` what readGuide returned for INSTALL.md. */
export function sharingRuleProblems({ read, files, codeLines, guide }) {
  const problems = [];
  const texts = Object.fromEntries(files.map((rel) => [rel, read(rel)]));
  for (const rel of files) problems.push(...toolWordsProblems(rel, texts[rel], codeLines));
  for (const rel of INSTALLER_RELS) problems.push(...stateAndBytesProblems(rel, texts[rel] ?? read(rel), codeLines));
  problems.push(...linkSentenceProblems(texts, codeLines));
  const uninstallers = { windows: read(UNINSTALLER_RELS.windows), mac: read(UNINSTALLER_RELS.mac) };
  problems.push(...shareLaterProblems({ installers: Object.fromEntries(INSTALLER_RELS.map((rel) => [rel, texts[rel] ?? read(rel)])), uninstallers, guide, codeLines }));
  problems.push(...settingsUninstallProblems(uninstallers));
  problems.push(...guideCommandProblems(guide));
  return problems;
}
