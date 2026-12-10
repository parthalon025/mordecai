// node tests/tools/dialogs.test.mjs
// The Manager Seam (ADR 0016): the host's dialogs Interface, one function that takes a dialog and returns an answer, held to
// one contract by its scripted Adapter (tests/installer/scripted-dialogs.mjs) and its console Adapter
// (scripts/install/setup/dialogs.mjs). The same dialogs and answers go to both: the scripted Adapter is given what the Manager
// does as its script, and the console Adapter, in a Node process of its own, as what they type, through a pipe on its standard
// input. The cases cover Cancel, an empty answer, options, defaults, a message that waits for no one, and the no-window
// failure. Each kind of question's prompt is checked against a copy of today's prompts (scripts/install/install-windows.mjs on
// main at 318d9ef), and the Windows installer harness's console answers (tests/installer/scenarios.ps1) still fit it. The real
// console read (no pipe) is the owner's Windows hand run.
// The winforms Adapter (scripts/install/setup/dialogs.mjs) gets the same cases, composed with a recording exec (the routing
// Adapter) whose answer to each PowerShell start plays the helper: the exact start (PowerShell by its bare name, the helper
// with -File), one start per dialog, the UTF-8 dialog and answer files with accented text both ways, a window closed with no
// button, an answer file that is no answer, and the one console fallback when the helper can't start, with the real console
// Adapter reading the pipe. The helper's real pop-ups are the installer harness's (#190).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dialogKind } from "../../scripts/install/setup/dialogs.mjs";
import { scriptedDialogs } from "../installer/scripted-dialogs.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIALOGS = pathToFileURL(path.join(APP, "scripts", "install", "setup", "dialogs.mjs")).href;

let bad = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else {
    bad++;
    console.log(`FAIL ${name}${detail ? `\n${detail}` : ""}`);
  }
};
const show = (value) => JSON.stringify(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- The dialogs the cases use, by name: today's questions and messages on the no-PowerShell route ----

// A pause: one button, waits for Enter on the console.
const SIGN_IN = {
  id: "sign-in",
  text: "Next, a browser opens. Sign in with your Microsoft 365 work or school account, then come back here.",
  buttons: ["OK"],
};
const APP_NAME = {
  id: "app-name",
  text: "What should the app be called? People see this name when they open it",
  buttons: ["OK", "Cancel"],
  field: { default: "Mordecai" },
};
const OPEN_NOW = { id: "open-now", text: "Open Mordecai now?", buttons: ["Open Mordecai", "Cancel"] };
const SHARE = {
  id: "share",
  text:
    "Mordecai is published. Who else should be able to open it?\n" +
    "Each person who opens it gets their own private Mordecai: their data stays in their own OneDrive.",
  buttons: ["OK", "Cancel"],
  options: ["Just me for now", "Specific people (you type their work emails)", "Anyone in my organization who has the link"],
};
// A warning: one button, in the caution tone.
const SHARE_FAILED = {
  id: "share-failed",
  text: "Sharing didn't work. Check the emails; you can share later with: ms app share their@email",
  buttons: ["OK"],
  caution: true,
};
const ENVIRONMENT_ID = {
  id: "environment-id",
  text:
    "Did your IT admin give you an environment ID for Mordecai? Paste it here.\n" +
    "If not, just press Enter: Mordecai goes in your own developer environment",
  buttons: ["OK", "Cancel"],
  field: {},
};

// ---- The four kinds of question every Adapter shows a dialog by ----
{
  const kinds = [SHARE, APP_NAME, ENVIRONMENT_ID, OPEN_NOW, SIGN_IN, SHARE_FAILED].map((dialog) => [dialog.id, dialogKind(dialog)]);
  const want = [["share", "choice"], ["app-name", "text"], ["environment-id", "text"], ["open-now", "yesNo"], ["sign-in", "goOn"], ["share-failed", "goOn"]];
  check("dialogKind: options are a choice, a field is text, two buttons are yes or no, one button goes on", same(kinds, want), show(kinds));
}

// ---- The scripted Adapter: answers by dialog id, records every dialog shown ----
{
  const dialogs = scriptedDialogs({ "sign-in": { button: "OK" } });
  const answer = dialogs(SIGN_IN);
  check("scripted: the dialog is answered by its id", same(answer, { button: "OK" }), show(answer));
  check("scripted: the dialog shown is recorded with its words and buttons", same(dialogs.shown(), [SIGN_IN]), show(dialogs.shown()));

  // A dialog the script doesn't answer fails the test, and names the dialog.
  let thrown = null;
  try {
    scriptedDialogs({ "sign-in": { button: "OK" } })(APP_NAME);
  } catch (error) {
    thrown = error;
  }
  check("scripted: a dialog the script doesn't answer fails, naming its id", thrown instanceof Error && /"app-name"/.test(thrown.message), String(thrown));
}
{
  // The flow under test may catch every failure around a step (setup's icons and weekly check do, and go on), so a test can't
  // rest on the throw alone: dialogs.done(), which every Module test ends with, fails naming each dialog that went wrong.
  const thrownBy = (run) => {
    try {
      run();
      return null;
    } catch (error) {
      return error;
    }
  };
  const dialogs = scriptedDialogs({ "sign-in": { button: "OK" }, "open-now": { button: "Start" } });
  dialogs(SIGN_IN);
  check("scripted: done() passes when every dialog shown was answered", thrownBy(() => dialogs.done()) === null, String(thrownBy(() => dialogs.done())));
  for (const dialog of [APP_NAME, OPEN_NOW, { id: "three-buttons", text: "Which?", buttons: ["Now", "Later", "Never"] }]) {
    thrownBy(() => dialogs(dialog)); // the flow swallows the failure and goes on
  }
  const error = thrownBy(() => dialogs.done());
  for (const [what, id] of [["a dialog the script doesn't answer", "app-name"], ["an answer the dialog doesn't offer", "open-now"], ["a dialog no Adapter can show", "three-buttons"]]) {
    check(`scripted: ${what}, its failure swallowed by the flow, still fails at done(), naming it`, error instanceof Error && error.message.includes(`"${id}"`), String(error));
  }
  check("scripted: unanswered() lists each of them", dialogs.unanswered().length === 3 && dialogs.unanswered().every((what) => typeof what === "string"), show(dialogs.unanswered()));
}

// ---- The console Adapter, in a Node process of its own whose standard input is a pipe holding what the Manager typed ----

// A program that asks its own question in the window, as the setup tool's connector picker does: it reads one line from the
// standard input it shares, a byte at a time, and says what it read.
const PROGRAM = [
  'const fs = require("node:fs");',
  "const one = Buffer.alloc(1);",
  "const bytes = [];",
  "while (fs.readSync(0, one, 0, 1, null) === 1 && one[0] !== 0x0a) if (one[0] !== 0x0d) bytes.push(one[0]);",
  'process.stdout.write(`the program read: ${Buffer.from(bytes).toString("utf8")}\\n`);',
].join("\n");

// The process shows the dialogs in order (a step "program" starts the program above in between), prints what the console
// Adapter prints, and reports the answers on its error stream.
const CONSOLE_RUN = [
  'import { spawnSync } from "node:child_process";',
  `import { consoleDialogs } from ${JSON.stringify(DIALOGS)};`,
  "const dialogs = consoleDialogs();",
  "const answers = [];",
  "for (const step of JSON.parse(process.env.MORDECAI_DIALOGS_CASE)) {",
  `  if (step === "program") spawnSync(process.execPath, ["-e", ${JSON.stringify(PROGRAM)}], { stdio: "inherit" });`,
  "  else answers.push(dialogs(step));",
  "}",
  "process.stderr.write(JSON.stringify(answers));",
].join("\n");

/** Shows the dialogs on the console Adapter, with typed as its standard input. Returns what it printed and the answers. */
function consoleRun(dialogs, typed) {
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", CONSOLE_RUN], {
    input: typed,
    env: { ...process.env, MORDECAI_DIALOGS_CASE: JSON.stringify(dialogs) },
    encoding: "utf8",
  });
  let answers = null;
  try {
    answers = JSON.parse(run.stderr);
  } catch {
    answers = `(no answers: exit ${run.status}) ${run.stderr}`;
  }
  return { printed: run.stdout, answers };
}

// ---- The winforms Adapter, in a Node process of its own, composed with a recording exec that plays the helper ----

// The helper, where the Adapter must start it from: beside the Adapter, in the app folder's scripts/install/setup.
const HELPER = path.join(APP, "scripts", "install", "setup", "show-dialog.ps1");
// Each dialog is one start of PowerShell by its bare name, found through PATH as the shells find it (so the installer harness's
// execution-policy and blocked-PowerShell stand-ins are in its way), running the helper with -File, as Install-Mordecai.cmd runs
// a script, and non-interactive, so a policy that would ask a question refuses instead. Then the dialog file, then the answer file.
const HELPER_START = { program: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", HELPER] };

/**
 * What the helper writes in its answer file when the Manager does `does` at the dialog it read (`sent`, the dialog file's
 * content), as show-dialog.ps1 does: the field starts out holding its default and the first option is chosen, so a press with
 * nothing typed or chosen writes those. `does` is what the scripted Adapter's script takes, or { closed: true } for the window
 * closed with no button pressed (its close box).
 */
function helperWrites(sent, does) {
  if (does.noWindow) return { noWindow: true };
  const answer = { button: does.closed ? null : does.button };
  if (sent.field) answer.text = does.text ?? sent.field.default;
  if (sent.options) answer.option = does.option ?? sent.options[0];
  return answer;
}

/**
 * The recording exec's answer to each PowerShell start: it plays the helper, as helper[k] says for the k-th start. What the
 * Manager does there (helperWrites), a text written as the answer file as it is, or "fails": the helper can't start, so
 * PowerShell writes nothing and is not ok (an execution policy refusing it). Each start's files are pushed onto starts.
 */
function playHelper(helper, starts) {
  return (command) => {
    const [asked, answered] = command.args.slice(-2);
    const bytes = fs.readFileSync(asked);
    starts.push({ asked, answered, bytes });
    const does = helper[starts.length - 1];
    if (does === undefined || does === "fails") return { ok: false };
    fs.writeFileSync(answered, typeof does === "string" ? does : JSON.stringify(helperWrites(JSON.parse(bytes.toString("utf8")), does)));
    return { ok: true };
  };
}

// The process composes the winforms Adapter with the routing exec Adapter (tests/installer/routing-exec.mjs), which records
// every call and answers each PowerShell start as playHelper does (its text copied in). The Adapter's fallback is the real console
// Adapter, so what the Manager types goes through a pipe on its standard input, as for the console cases: a case that never
// falls back types nothing, and one that falls back when it shouldn't reads the end of the input (the no-window failure)
// instead of waiting on this suite's own console. It prints what the console Adapter prints, and reports on its error stream
// the answers (what a dialog threw, as { threw }), the calls, and each start's dialog file and whether its files were left.
const ROUTING = pathToFileURL(path.join(APP, "tests", "installer", "routing-exec.mjs")).href;
const WINFORMS_RUN = [
  'import fs from "node:fs";',
  'import os from "node:os";',
  'import path from "node:path";',
  `import { winformsDialogs } from ${JSON.stringify(DIALOGS)};`,
  `import { routingExec } from ${JSON.stringify(ROUTING)};`,
  String(helperWrites),
  String(playHelper),
  "const plan = JSON.parse(process.env.MORDECAI_WINFORMS_CASE);",
  'const root = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-winforms-"));',
  "const starts = [];",
  "try {",
  "  const exec = routingExec({ root, answer: playHelper(plan.helper, starts) });",
  "  const ask = winformsDialogs(exec);",
  "  const answers = plan.dialogs.map((dialog) => {",
  "    try {",
  "      return ask(dialog);",
  "    } catch (error) {",
  "      return { threw: error.message };",
  "    }",
  "  });",
  '  const files = starts.map((s) => ({ asked: s.asked, answered: s.answered, bytes: s.bytes.toString("base64"), left: fs.existsSync(s.asked) || fs.existsSync(s.answered) }));',
  "  process.stderr.write(JSON.stringify({ answers, calls: exec.calls(), starts: files }));",
  "} finally {",
  "  fs.rmSync(root, { recursive: true, force: true });",
  "}",
].join("\n");

/**
 * Shows the dialogs on the winforms Adapter, the helper played as helper says, with typed as standard input. Returns what it
 * printed, the answers, the calls, and each PowerShell start's files: the dialog file's bytes and whether they were left.
 */
function winformsRun(dialogs, helper, typed = "") {
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", WINFORMS_RUN], {
    input: typed,
    env: { ...process.env, MORDECAI_WINFORMS_CASE: JSON.stringify({ dialogs, helper }) },
    encoding: "utf8",
  });
  try {
    const { answers, calls, starts } = JSON.parse(run.stderr);
    return { printed: run.stdout, answers, calls, starts: starts.map((s) => ({ ...s, bytes: Buffer.from(s.bytes, "base64") })) };
  } catch {
    return { printed: run.stdout, answers: `(no answers: exit ${run.status}) ${run.stderr}`, calls: [], starts: [] };
  }
}

// ---- One contract, both Adapters ----

// Each case is one dialog and what the Manager does: scripted (the script's entry) and typed (the console's input). Both
// Adapters must give back the same answer. prompt is checked character for character against a copy of what the no-PowerShell
// route prints for that kind of question today (scripts/install/install-windows.mjs on main at 318d9ef: ask, confirm,
// pressEnter, and the share and environment-id questions). A change to a prompt there before #177 retires it goes red only
// through the harness's rules, below.
const CASES = [
  {
    name: "press Enter to go on",
    dialog: SIGN_IN,
    scripted: { button: "OK" },
    typed: "\r\n",
    answer: { button: "OK" },
    prompt: "\nNext, a browser opens. Sign in with your Microsoft 365 work or school account, then come back here.\nPress Enter to go on. ",
  },
  {
    name: "text with a default, nothing typed",
    dialog: APP_NAME,
    scripted: { button: "OK" },
    typed: "\r\n",
    answer: { button: "OK", text: "Mordecai" },
    prompt: "\nWhat should the app be called? People see this name when they open it [Mordecai]: ",
  },
  {
    name: "text with a default, an empty answer comes back as the default",
    dialog: APP_NAME,
    scripted: { button: "OK", text: "" },
    typed: "\n",
    answer: { button: "OK", text: "Mordecai" },
  },
  {
    // Cleaning (quotes, percent signs, spaces) is the setup Module's, never an Adapter's.
    name: "text with a default, a typed answer comes back as typed, uncleaned",
    dialog: APP_NAME,
    scripted: { button: "OK", text: '  "Zoë\'s" Mordecai 100%  ' },
    typed: '  "Zoë\'s" Mordecai 100%  \r\n',
    answer: { button: "OK", text: '  "Zoë\'s" Mordecai 100%  ' },
  },
  {
    name: "text with no default, an empty answer",
    dialog: ENVIRONMENT_ID,
    scripted: { button: "OK", text: "" },
    typed: "\r\n",
    answer: { button: "OK", text: "" },
    prompt:
      "\nDid your IT admin give you an environment ID for Mordecai? Paste it here.\n" +
      "If not, just press Enter: Mordecai goes in your own developer environment: ",
  },
  {
    name: "yes or no, Y and Enter is the first button",
    dialog: OPEN_NOW,
    scripted: { button: "Open Mordecai" },
    typed: "Y\r\n",
    answer: { button: "Open Mordecai" },
    prompt: "\nOpen Mordecai now? Press Y and Enter for yes, or just Enter for no: ",
  },
  {
    name: "yes or no, yes in any letters is the first button",
    dialog: OPEN_NOW,
    scripted: { button: "Open Mordecai" },
    typed: " yEs \n",
    answer: { button: "Open Mordecai" },
  },
  {
    name: "Cancel: yes or no, Enter alone is the second button, Cancel, which answers no button",
    dialog: OPEN_NOW,
    scripted: { button: "Cancel" },
    typed: "\r\n",
    answer: { button: null },
  },
  {
    name: "yes or no without Cancel, anything but yes is the second button",
    dialog: { id: "newer-version", text: "A newer Mordecai is out. Update now?", buttons: ["Update now", "Later"] },
    scripted: { button: "Later" },
    typed: "n\r\n",
    answer: { button: "Later" },
  },
  {
    name: "a numbered choice, nothing chosen is the first option",
    dialog: SHARE,
    scripted: { button: "OK" },
    typed: "\r\n",
    answer: { button: "OK", option: "Just me for now" },
    prompt:
      "\nMordecai is published. Who else should be able to open it?\n" +
      "Each person who opens it gets their own private Mordecai: their data stays in their own OneDrive.\n" +
      "  1  Just me for now\n" +
      "  2  Specific people (you type their work emails)\n" +
      "  3  Anyone in my organization who has the link\n" +
      "Type 1, 2 or 3 [1]: ",
  },
  {
    name: "a numbered choice, a number chooses its option",
    dialog: SHARE,
    scripted: { button: "OK", option: "Anyone in my organization who has the link" },
    typed: "3\r\n",
    answer: { button: "OK", option: "Anyone in my organization who has the link" },
  },
  {
    name: "a numbered choice, a number naming no option is the first option, as today",
    dialog: SHARE,
    scripted: { button: "OK" },
    typed: "4\r\n",
    answer: { button: "OK", option: "Just me for now" },
  },
  {
    name: "a numbered choice of two, Cancel offered",
    dialog: { id: "two-ways", text: "Which way?", buttons: ["OK", "Cancel"], options: ["This way", "That way"] },
    scripted: { button: "OK", option: "That way" },
    typed: "2\n",
    answer: { button: "OK", option: "That way" },
    prompt: "\nWhich way?\n  1  This way\n  2  That way\nType 1 or 2 [1]: ",
  },
  {
    // No one can answer: not the default, not no, not Cancel.
    name: "no window: the input ends before a text question's answer",
    dialog: APP_NAME,
    scripted: { noWindow: true },
    typed: "",
    answer: { noWindow: true },
  },
  {
    name: "no window: the input ends before a yes or no answer",
    dialog: OPEN_NOW,
    scripted: { noWindow: true },
    typed: "",
    answer: { noWindow: true },
  },
];

for (const c of CASES) {
  const scripted = scriptedDialogs({ [c.dialog.id]: c.scripted })(c.dialog);
  check(`scripted, ${c.name}: the answer`, same(scripted, c.answer), show(scripted));
  const typed = consoleRun([c.dialog], c.typed);
  check(`console, ${c.name}: the answer`, same(typed.answers, [c.answer]), show(typed.answers));
  if (c.prompt !== undefined) check(`console, ${c.name}: today's prompt, character for character`, typed.printed === c.prompt, show(typed.printed));
}

// ---- The Windows installer harness's console answers fit the console Adapter's prompts as they are ----

// Each question the no-PowerShell route asks today, and the answer each line the harness types for it must give.
const HARNESS_QUESTIONS = [
  { dialog: SIGN_IN, answers: { "\r\n": { button: "OK" } } },
  {
    dialog: {
      id: "connectors",
      text:
        "Next, Mordecai connects to 6 Microsoft services, one at a time.\n" +
        "For each one, this window asks which connection to use. Use the arrow keys and Enter to choose a new connection " +
        "(or your existing one, if it lists one). If a browser opens, sign in there.",
      buttons: ["OK"],
    },
    answers: { "\r\n": { button: "OK" } },
  },
  { dialog: APP_NAME, answers: { "\r\n": { button: "OK", text: "Mordecai" } } },
  {
    dialog: ENVIRONMENT_ID,
    answers: {
      "\r\n": { button: "OK", text: "" },
      "11111111-2222-4333-8444-555555555555\r\n": { button: "OK", text: "11111111-2222-4333-8444-555555555555" },
    },
  },
  {
    dialog: SHARE,
    answers: {
      "1\r\n": { button: "OK", option: SHARE.options[0] },
      "2\r\n": { button: "OK", option: SHARE.options[1] },
      "3\r\n": { button: "OK", option: SHARE.options[2] },
    },
  },
  {
    dialog: { id: "share-emails", text: "Type their work emails, separated by commas", buttons: ["OK", "Cancel"], field: {} },
    answers: { "ana@example.com, ben@example.com\r\n": { button: "OK", text: "ana@example.com, ben@example.com" } },
  },
  { dialog: OPEN_NOW, answers: { "\r\n": { button: null } } },
];
{
  // The harness's rules (tests/installer/scenarios.ps1): @{ Prompt = '<regex>'; Send = <text> }. A rule answers the question
  // when its regex matches the end of what the window printed since the last answer, in any letter case, as -match does.
  const scenarios = fs.readFileSync(path.join(APP, "tests", "installer", "scenarios.ps1"), "utf8");
  const variables = Object.fromEntries([...scenarios.matchAll(/^\$(\w+) = '((?:[^']|'')*)'\s*$/gm)].map((m) => [m[1], m[2].replace(/''/g, "'")]));
  const psText = (literal) =>
    literal.startsWith("'")
      ? literal.slice(1, -1).replace(/''/g, "'")
      : literal.slice(1, -1).replace(/`(.)|\$(\w+)/g, (_, escaped, name) => (escaped ? ({ r: "\r", n: "\n" }[escaped] ?? escaped) : variables[name]));
  const rules = [...scenarios.matchAll(/Prompt = '((?:[^']|'')*)'; Send = ("(?:[^"`]|`.)*"|'(?:[^']|'')*')/g)].map((m) => ({
    prompt: new RegExp(`${m[1].replace(/''/g, "'")}\\s*$`, "i"),
    send: psText(m[2]),
  }));
  check("harness: its console rules are found", rules.length >= 10, `${rules.length} rules`);
  for (const { dialog, answers } of HARNESS_QUESTIONS) {
    const { printed } = consoleRun([dialog], "\n");
    const fitting = rules.filter((rule) => rule.prompt.test(printed));
    check(`harness: a console rule answers "${dialog.id}"`, fitting.length > 0, show(printed));
    for (const rule of fitting) {
      const want = answers[rule.send];
      const got = consoleRun([dialog], rule.send).answers;
      check(`harness: "${dialog.id}" typed ${show(rule.send)} gives the answer it gives today`, want !== undefined && same(got, [want]), show(got));
    }
  }
}

// ---- What no Manager can do, and what no Adapter can show ----
{
  const refused = (script, dialog) => {
    try {
      scriptedDialogs(script)(dialog);
      return null;
    } catch (error) {
      return error;
    }
  };
  // A script that does what the dialog doesn't offer fails, naming the dialog: a test can't pass on a press no Manager can make.
  const impossible = [
    ["a button the dialog doesn't offer", { "open-now": { button: "Start" } }, OPEN_NOW],
    ["Cancel where the dialog doesn't offer it", { "sign-in": { button: "Cancel" } }, SIGN_IN],
    ["an option the dialog doesn't offer", { share: { button: "OK", option: "Everyone" } }, SHARE],
    ["text for a dialog with no field", { "open-now": { button: "Open Mordecai", text: "yes" } }, OPEN_NOW],
  ];
  for (const [what, script, dialog] of impossible) {
    const error = refused(script, dialog);
    check(`scripted: ${what} fails, naming the dialog`, error instanceof Error && error.message.includes(`"${dialog.id}"`), String(error));
  }
  // A dialog every Adapter can show has one or two buttons (a question's second one is Cancel), a field or options but not
  // both, and an id. Both Adapters refuse any other, naming it.
  const unshowable = [
    ["three buttons", { id: "three-buttons", text: "Which?", buttons: ["Now", "Later", "Never"] }],
    ["no button", { id: "no-button", text: "Wait.", buttons: [] }],
    ["Cancel first", { id: "cancel-first", text: "Go on?", buttons: ["Cancel", "OK"] }],
    ["a field and options", { id: "field-and-options", text: "Which?", buttons: ["OK"], field: {}, options: ["One", "Two"] }],
    ["a question whose second button isn't Cancel", { id: "text-or-later", text: "Name?", buttons: ["OK", "Later"], field: {} }],
    ["no options to choose from", { id: "no-options", text: "Which?", buttons: ["OK"], options: [] }],
  ];
  for (const [what, dialog] of unshowable) {
    const scripted = refused({ [dialog.id]: { button: dialog.buttons[0] ?? "OK" } }, dialog);
    check(`scripted: a dialog with ${what} is refused, naming it`, scripted instanceof Error && scripted.message.includes(`"${dialog.id}"`), String(scripted));
    const typed = consoleRun([dialog], "\n");
    check(`console: a dialog with ${what} is refused, naming it`, typeof typed.answers === "string" && typed.answers.includes(`"${dialog.id}"`), show(typed));
    const winforms = winformsRun([dialog], []);
    check(`winforms: a dialog with ${what} is refused, naming it, and PowerShell is never started`, winforms.answers[0]?.threw?.includes(`"${dialog.id}"`) && winforms.calls.length === 0, show(winforms));
  }
  // A dialog with no id has no name to give: the refusal says so.
  const noId = { text: "Go on?", buttons: ["OK"] };
  const said = "The dialog with no id can't be shown: it has no id.";
  const scripted = refused({}, noId);
  check("scripted: a dialog with no id is refused, saying it has none", scripted?.message === said, String(scripted));
  const typed = consoleRun([noId], "\n");
  check("console: a dialog with no id is refused, saying it has none", typeof typed.answers === "string" && typed.answers.includes(said), show(typed));
  const winforms = winformsRun([noId], []);
  check("winforms: a dialog with no id is refused, saying it has none", winforms.answers[0]?.threw === said && winforms.calls.length === 0, show(winforms));
}

// ---- The console Adapter reads only its own line ----
{
  // A program started between two questions reads the next line from the same input, and the second question the one after.
  const run = consoleRun([OPEN_NOW, "program", APP_NAME], "Y\r\nfor the connector picker\r\n\r\n");
  check("console: a program started between two questions reads the line typed for it", run.printed.includes("the program read: for the connector picker\n"), show(run.printed));
  check("console: and each question gets its own line", same(run.answers, [{ button: "Open Mordecai" }, { button: "OK", text: "Mordecai" }]), show(run.answers));
}

// ---- A message (one button, the caution tone) is printed and waits for no one; a pause (one button) waits for Enter ----
{
  // Today's route prints a stop or a warning and reads nothing: only its two "Next, ..." pauses wait. So the line typed after a
  // message is the next question's.
  const scripted = scriptedDialogs({ [SHARE_FAILED.id]: { button: "OK" }, [APP_NAME.id]: { button: "OK" } });
  const answers = [scripted(SHARE_FAILED), scripted(APP_NAME)];
  const want = [{ button: "OK" }, { button: "OK", text: "Mordecai" }];
  check("scripted: a message is answered by its id, like any dialog", same(answers, want), show(answers));
  const run = consoleRun([SHARE_FAILED, APP_NAME], "\r\n");
  check("console: a message reads no line, so the next question gets it", same(run.answers, want), show(run.answers));
  check(
    "console: a message is printed as today, with no prompt, and the next question's prompt follows it",
    run.printed === `\n${SHARE_FAILED.text}\n` + "\nWhat should the app be called? People see this name when they open it [Mordecai]: ",
    show(run.printed),
  );
}

// ---- The no-window failure is not Cancel ----
{
  const cancel = scriptedDialogs({ "open-now": { button: "Cancel" } })(OPEN_NOW);
  const noWindow = scriptedDialogs({ "open-now": { noWindow: true } })(OPEN_NOW);
  check("scripted: the no-window failure and Cancel are different answers", noWindow.noWindow === true && cancel.noWindow === undefined && !same(noWindow, cancel), show([noWindow, cancel]));
  const typed = consoleRun([OPEN_NOW, OPEN_NOW], "\r\n").answers;
  check("console: the no-window failure and Cancel are different answers", same(typed, [{ button: null }, { noWindow: true }]), show(typed));
  // A console with nothing to read at all: standard input is the null device.
  const nothing = spawnSync(process.execPath, ["--input-type=module", "-e", CONSOLE_RUN], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, MORDECAI_DIALOGS_CASE: JSON.stringify([APP_NAME]) },
    encoding: "utf8",
  });
  check("console: with no input at all, the no-window failure", nothing.stderr === JSON.stringify([{ noWindow: true }]), show(nothing.stderr));
}

// ---- The winforms Adapter: each dialog through the WinForms helper, started through the host's exec ----

{
  // Text with accented letters both ways: in the dialog's words, buttons, default and options, and in what the Manager types.
  const NAME = { id: "app-name", text: "Wie soll die App heißen? «Zoë» sieht diesen Namen", buttons: ["Écrire", "Cancel"], field: { default: "Café Zoë" } };
  const WAY = { id: "which-way", text: "Welcher Weg?\nDer zweite ist länger.", buttons: ["Gehen", "Cancel"], options: ["Über die Brücke", "Durch den Wald"] };
  const typed = "Zoë's Ñandú café 😀";
  const run = winformsRun([NAME, WAY, SIGN_IN], [{ button: "Écrire", text: typed }, { button: "Gehen", option: "Durch den Wald" }, { button: "OK" }]);
  check("winforms: one PowerShell start per dialog, and nothing else started", run.calls.length === 3, show(run.calls));
  run.calls.forEach((call, i) => {
    const want = { program: HELPER_START.program, args: [...HELPER_START.args, run.starts[i]?.asked, run.starts[i]?.answered], cwd: null, mode: "quiet", env: {}, input: null };
    const got = { program: call.program, args: call.args, cwd: call.cwd, mode: call.mode, env: call.env, input: call.input };
    check(`winforms: dialog ${i + 1} starts PowerShell by its bare name, running the helper with its dialog file and answer file`, same(got, want), show(got));
  });
  check("winforms: each dialog has a dialog file and an answer file of its own", new Set(run.starts.flatMap((s) => [s.asked, s.answered])).size === 6, show(run.starts));
  check("winforms: no dialog's files are left behind", run.starts.every((s) => !s.left), show(run.starts.map((s) => s.left)));

  // The dialog file: UTF-8 without a byte-order mark, the accented letters as themselves, holding all the helper shows.
  const [nameFile, wayFile] = run.starts.map((s) => s.bytes);
  const utf8 = (bytes) => Buffer.from(bytes.toString("utf8"), "utf8").equals(bytes) && !(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf);
  check("winforms: the dialog file is UTF-8 without a byte-order mark", nameFile !== undefined && utf8(nameFile) && utf8(wayFile), show([nameFile?.subarray(0, 3), wayFile?.subarray(0, 3)]));
  check("winforms: the accented letters go into the dialog file as UTF-8, not escaped", ["heißen", "«Zoë»", "Écrire", "Café Zoë"].every((word) => nameFile?.includes(Buffer.from(word, "utf8"))), String(nameFile));
  const sentName = { title: "Mordecai setup", text: NAME.text, buttons: NAME.buttons, caution: false, field: { default: "Café Zoë" }, options: null };
  const sentWay = { title: "Mordecai setup", text: WAY.text, buttons: WAY.buttons, caution: false, field: null, options: WAY.options };
  check("winforms: the dialog file holds today's window title, the words, the buttons, the tone and the field's default", nameFile !== undefined && same(JSON.parse(nameFile.toString("utf8")), sentName), String(nameFile));
  check("winforms: the dialog file holds the options", wayFile !== undefined && same(JSON.parse(wayFile.toString("utf8")), sentWay), String(wayFile));

  // The answer file: what the Manager typed or chose comes back exactly, accented letters and all.
  const want = [{ button: "Écrire", text: typed }, { button: "Gehen", option: "Durch den Wald" }, { button: "OK" }];
  check("winforms: the answer file's accented text comes back exactly, as typed", same(run.answers, want), show(run.answers));
}

// The contract's cases, through the helper: the same dialogs, what the Manager does at each, and the answer every Adapter gives.
for (const c of CASES) {
  const { answers } = winformsRun([c.dialog], [c.scripted]);
  check(`winforms, ${c.name}: the answer`, same(answers, [c.answer]), show(answers));
}

// A window closed with no button pressed (its close box) is its last button, as Enter alone is on the console: Cancel where the
// dialog offers it, the other answer of a yes or no without Cancel, and a pause's or a message's only button.
{
  const LATER = { id: "newer-version", text: "A newer Mordecai is out. Update now?", buttons: ["Update now", "Later"] };
  const closed = [
    ["a text question is Cancel, not its default", APP_NAME, { button: null }],
    ["a choice is Cancel, not its first option", SHARE, { button: null }],
    ["a yes or no with Cancel is Cancel", OPEN_NOW, { button: null }],
    ["a yes or no without Cancel is its other answer", LATER, { button: "Later" }],
    ["a pause goes on", SIGN_IN, { button: "OK" }],
    ["a message goes on", SHARE_FAILED, { button: "OK" }],
  ];
  for (const [what, dialog, want] of closed) {
    const { answers } = winformsRun([dialog], [{ closed: true }]);
    check(`winforms: closed with no button pressed, ${what}`, same(answers, [want]), show(answers));
  }
}

// ---- The winforms Adapter falls back to the console once, for the rest of the run, when the helper can't start ----

// Today's console prompts for the dialogs these cases use, from the contract's cases above.
const promptOf = (dialog) => CASES.find((c) => c.dialog === dialog && c.prompt !== undefined).prompt;
const powershellStarts = (calls) => calls.filter((call) => call.program === "powershell.exe").length;
{
  // The helper can't start at the first dialog: it and every later one are asked on the console.
  const run = winformsRun([APP_NAME, OPEN_NOW, SHARE], ["fails"], "Zoë\r\nY\r\n2\r\n");
  const want = [{ button: "OK", text: "Zoë" }, { button: "Open Mordecai" }, { button: "OK", option: SHARE.options[1] }];
  check("winforms: the helper can't start, so that dialog and every later one are answered on the console", same(run.answers, want), show(run.answers));
  check("winforms: and each is asked with today's console prompt", run.printed === promptOf(APP_NAME) + promptOf(OPEN_NOW) + promptOf(SHARE), show(run.printed));
  check("winforms: and no further PowerShell start is tried", run.calls.length === 1 && powershellStarts(run.calls) === 1, show(run.calls));
}
{
  // The helper answers the first dialog and can't start at the second: from the second on, the console.
  const run = winformsRun([SIGN_IN, APP_NAME, OPEN_NOW], [{ button: "OK" }, "fails"], "Ana\r\n\r\n");
  const want = [{ button: "OK" }, { button: "OK", text: "Ana" }, { button: null }];
  check("winforms: a later failed start moves that dialog and the rest to the console", same(run.answers, want), show(run.answers));
  check("winforms: the dialog the helper showed is not asked again on the console", run.printed === promptOf(APP_NAME) + promptOf(OPEN_NOW), show(run.printed));
  check("winforms: two PowerShell starts, the second the failed one, then none", run.calls.length === 2 && powershellStarts(run.calls) === 2, show(run.calls));
}
{
  // After the fallback, no one to answer on the console is the no-window failure, never Cancel.
  const run = winformsRun([OPEN_NOW], ["fails"], "");
  check("winforms: after the fallback, a console with nothing to read is the no-window failure", same(run.answers, [{ noWindow: true }]), show(run.answers));
}
{
  // An answer file that is no answer to the dialog is never read as one (no default, no first option, no crash): the helper
  // didn't do its work, so that dialog and the rest go to the console, as when it can't start.
  const notAnswers = [
    ["text that isn't JSON", APP_NAME, "OK Zoë", "Zoë\r\n", { button: "OK", text: "Zoë" }],
    ["no answer at all (null)", APP_NAME, "null", "Zoë\r\n", { button: "OK", text: "Zoë" }],
    ["a button the dialog doesn't offer", OPEN_NOW, '{"button":"Start"}', "Y\r\n", { button: "Open Mordecai" }],
    ["a text question's main button with no text", APP_NAME, '{"button":"OK"}', "Zoë\r\n", { button: "OK", text: "Zoë" }],
    ["a text that isn't text", APP_NAME, '{"button":"OK","text":5}', "Zoë\r\n", { button: "OK", text: "Zoë" }],
    ["an option the dialog doesn't offer", SHARE, '{"button":"OK","option":"Everyone"}', "3\r\n", { button: "OK", option: SHARE.options[2] }],
    ["a choice's main button with no option", SHARE, '{"button":"OK"}', "3\r\n", { button: "OK", option: SHARE.options[2] }],
  ];
  for (const [what, dialog, written, typed, want] of notAnswers) {
    const run = winformsRun([dialog, SIGN_IN], [written, { button: "OK" }], `${typed}\r\n`);
    check(`winforms: an answer file with ${what} sends that dialog and the rest to the console`, same(run.answers, [want, { button: "OK" }]) && run.printed.endsWith(promptOf(SIGN_IN)), show(run));
    check(`winforms: an answer file with ${what}: no further PowerShell start`, powershellStarts(run.calls) === 1, show(run.calls));
  }
}
{
  // An answer file that starts with a byte-order mark (PowerShell's own UTF-8 writers add one) reads the same.
  const { answers } = winformsRun([APP_NAME], ['\uFEFF{"button":"OK","text":"Zoë"}']);
  check("winforms: an answer file with a byte-order mark is read as UTF-8 all the same", same(answers, [{ button: "OK", text: "Zoë" }]), show(answers));
}

console.log(`dialogs contract (${process.platform}): ${passed} checks passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
