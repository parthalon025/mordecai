// The Manager Seam (ADR 0016): the host's dialogs Interface, its contract, and its console and winforms Adapters.
//
// dialogs(dialog) returns an answer: one function. Every Adapter satisfies the same contract, and tests/tools/dialogs.test.mjs
// holds them to it: console and winforms (here), scripted (tests/installer/scripted-dialogs.mjs, for tests), and later osascript.
// - A dialog: { id, text, buttons, caution?, field?: { default? }, options? }. The id is stable: tests answer by it. buttons are
//   one or two labels, the main one first; a dialog offers Cancel by listing CANCEL second. A question has a text field, with
//   an optional default, or options to choose from, the first the default; never both, and nothing but Cancel beside its main
//   button. checkDialog refuses any other dialog, naming it. caution asks for the caution tone.
// - Its kind (dialogKind) is one of four, from its shape: "choice" (options), "text" (a field), "yesNo" (two buttons) or
//   "goOn" (one button). Every Adapter shows a dialog by its kind. A goOn dialog in the caution tone is a message (a stop, a
//   warning); without it, a pause. A window waits for its button either way. The console has no tone: it prints a message as
//   today's no-PowerShell route prints a stop or a warning, reads nothing and answers its button, and waits for Enter only at a
//   pause, so the line typed next is the next question's.
// - An answer: { button } for the button pressed, with text (the field's) or option (the one chosen); { button: null } for
//   Cancel; NO_WINDOW, { noWindow: true }, when no window could be shown, so no one could answer: a failure, never Cancel. On
//   the console, the input ending before an answer is that failure.
// - A field starts out holding its default, so an empty answer comes back as the default (as the empty text when it has none),
//   and no option chosen comes back as the first option. pressed() builds every Adapter's answer, so this holds for all of them.
// - No Adapter cleans an answer: typed text comes back as typed, without its line ending. The setup Module's one cleaning rule
//   applies to the answer.
import { Buffer } from "node:buffer";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import tty from "node:tty";
import { fileURLToPath } from "node:url";

// ---- The answer every Adapter gives ----

/** The button that cancels: a dialog offers Cancel by listing it among its buttons. Pressing it answers no button. */
export const CANCEL = "Cancel";

/** The answer when no window can be shown, so no one can answer: a failure, never Cancel. */
export const NO_WINDOW = Object.freeze({ noWindow: true });

/**
 * Refuses, naming it, a dialog that not every Adapter can show. Every Adapter calls this first. A dialog has an id, its text,
 * one or two buttons (the first the main one, so never Cancel), and a text field or options to choose from, not both; a
 * dialog with a field or options has Cancel as its only second button.
 */
export function checkDialog(dialog) {
  const { id, text, buttons, caution, field, options } = dialog ?? {};
  const refuse = (why) => {
    throw new TypeError(`The dialog ${typeof id === "string" && id ? `"${id}"` : "with no id"} can't be shown: ${why}.`);
  };
  // A list of texts, none empty, each named once.
  const distinctLabels = (list) => Array.isArray(list) && list.every((label) => typeof label === "string" && label) && new Set(list).size === list.length;
  if (typeof id !== "string" || !id) refuse("it has no id");
  if (typeof text !== "string") refuse("it has no text");
  if (!distinctLabels(buttons) || buttons.length < 1 || buttons.length > 2) refuse("it needs one or two buttons, each named once");
  if (buttons[0] === CANCEL) refuse("Cancel is never its first button");
  if (caution !== undefined && typeof caution !== "boolean") refuse("its caution tone is on or off");
  if (field !== undefined && (typeof field !== "object" || field === null || (field.default !== undefined && typeof field.default !== "string"))) {
    refuse("its field's default is a text");
  }
  if (options !== undefined && (!distinctLabels(options) || options.length < 1)) refuse("its options are texts, each named once");
  if (field && options) refuse("it has a field or options, not both");
  if ((field || options) && buttons.length > 1 && buttons[1] !== CANCEL) refuse("a question's second button is Cancel");
}

/**
 * The kind of question a dialog asks, from its shape: "choice" (options to choose from), "text" (a text field), "yesNo" (two
 * buttons) or "goOn" (one button: a pause, or in the caution tone a message). Every Adapter shows a dialog by its kind.
 */
export function dialogKind({ buttons, field, options }) {
  if (options) return "choice";
  if (field) return "text";
  return buttons.length > 1 ? "yesNo" : "goOn";
}

/**
 * The answer to a dialog whose button the Manager pressed, with what they entered: the text typed in the field, or the
 * option chosen. A field starts out holding its default, so an empty answer comes back as the default (as the empty text when
 * the field has none).
 */
export function pressed(dialog, button, entered = "") {
  if (button === CANCEL) return { button: null };
  switch (dialogKind(dialog)) {
    case "text":
      return { button, text: entered || (dialog.field.default ?? "") };
    case "choice":
      return { button, option: entered || dialog.options[0] };
    default:
      return { button };
  }
}

// ---- The console Adapter: today's questions in the black window ----

/**
 * Reads one typed line, without its line ending, or null when there is no one to answer: the input ended before a line began,
 * or the console couldn't be read. It reads the console directly when there is one, and standard input otherwise, one byte at
 * a time, so nothing is left reading when a program that asks its own questions (the connector picker) has the window.
 */
function readLine() {
  let fd = 0;
  let opened = false;
  // tty.isatty, not process.stdin.isTTY: reading process.stdin would make Node's own reader for it.
  if (process.platform === "win32" && tty.isatty(0)) {
    try {
      fd = fs.openSync("\\\\.\\CONIN$", "rs");
    } catch {
      return null;
    }
    opened = true;
  }
  const bytes = [];
  const one = Buffer.alloc(1);
  let began = false;
  try {
    for (;;) {
      let n = 0;
      try {
        n = fs.readSync(fd, one, 0, 1, null);
      } catch (error) {
        // Nothing typed yet on an input that doesn't wait: wait a moment rather than spin.
        if (error.code === "EAGAIN") {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
          continue;
        }
        if (error.code === "EOF") break; // Windows' end of a pipe
        return null;
      }
      if (n === 0) break;
      began = true;
      if (one[0] === 0x0a) break;
      if (one[0] !== 0x0d) bytes.push(one[0]);
    }
  } finally {
    if (opened) fs.closeSync(fd);
  }
  return began ? Buffer.from(bytes).toString("utf8") : null;
}

/** "1, 2 or 3": the numbers a numbered choice of count options takes. */
function numbersTaken(count) {
  const numbers = Array.from({ length: count }, (_, i) => String(i + 1));
  return numbers.length > 1 ? `${numbers.slice(0, -1).join(", ")} or ${numbers.at(-1)}` : numbers[0];
}

/**
 * How the console asks each kind of question: prompt is what it prints, the dialog's words and then the prompt the
 * no-PowerShell route gives that kind today; answer is the answer the line typed gives. As today, a question (text or a
 * choice) is always answered with its main button: the console offers no Cancel there.
 */
const CONSOLE = {
  // A numbered choice, the first option the default. A number that names no option chooses the default, as today.
  choice: {
    prompt: ({ text, options }) => `\n${text}\n${options.map((option, i) => `  ${i + 1}  ${option}\n`).join("")}Type ${numbersTaken(options.length)} [1]: `,
    answer: (dialog, line) => pressed(dialog, dialog.buttons[0], dialog.options.find((_, i) => String(i + 1) === line.trim())),
  },
  // Text, its default in brackets.
  text: {
    prompt: ({ text, field }) => `\n${text}${field.default ? ` [${field.default}]` : ""}: `,
    answer: (dialog, line) => pressed(dialog, dialog.buttons[0], line),
  },
  // Yes or no: Y (or yes, in any letters) is the main button; anything else is the second one, Cancel or another.
  yesNo: {
    prompt: ({ text }) => `\n${text} Press Y and Enter for yes, or just Enter for no: `,
    answer: (dialog, line) => pressed(dialog, dialog.buttons[/^y(es)?$/i.test(line.trim()) ? 0 : 1]),
  },
  // A pause: Enter goes on.
  goOn: {
    prompt: ({ text }) => `\n${text}\nPress Enter to go on. `,
    answer: (dialog) => pressed(dialog, dialog.buttons[0]),
  },
};

/** The console dialogs Adapter: each dialog is asked as the no-PowerShell route asks it, in the words and prompts it uses today. */
export function consoleDialogs() {
  return (dialog) => {
    checkDialog(dialog);
    const kind = dialogKind(dialog);
    // A message (a stop, a warning) is printed as today, and nothing is read: the line typed next is the next question's.
    if (kind === "goOn" && dialog.caution) {
      process.stdout.write(`\n${dialog.text}\n`);
      return pressed(dialog, dialog.buttons[0]);
    }
    process.stdout.write(CONSOLE[kind].prompt(dialog));
    const line = readLine();
    return line === null ? NO_WINDOW : CONSOLE[kind].answer(dialog, line);
  };
}

// ---- The winforms Adapter: each dialog in a small window, shown by the WinForms helper ----

// The helper (show-dialog.ps1, beside this file): a small PowerShell script that shows one dialog and writes what the Manager
// did. It holds no flow (tests/lint/installer.mjs holds it to that); the answer is made here.
const HELPER = fileURLToPath(new URL("./show-dialog.ps1", import.meta.url));
// The pop-ups' window title, today's: the installer harness finds the pop-ups by it.
const TITLE = "Mordecai setup";
// How the helper starts: PowerShell by its bare name, found through PATH as the shells find it, so the installer harness's
// execution-policy and blocked-PowerShell stand-ins are in its way. The helper runs as a script file (-File), as the shells run
// one, never as a command's text; non-interactive, so a policy that would ask a question refuses instead.
const POWERSHELL = "powershell.exe";
const START = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", HELPER];

/**
 * Shows one dialog through the helper, in one PowerShell start: the answer, or null when the helper gave none, because it
 * couldn't start (an execution policy that allows only signed scripts refuses it) or what it wrote is no answer to the dialog.
 * Text goes in and comes out as UTF-8 files in a folder of their own, removed after the dialog.
 */
function throughHelper(exec, dialog) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mordecai-dialog-"));
  try {
    const asked = path.join(folder, "dialog.json");
    const answered = path.join(folder, "answer.json");
    const { text, buttons, caution, field, options } = dialog;
    const shown = { title: TITLE, text, buttons, caution: caution === true, field: field ? { default: field.default ?? "" } : null, options: options ?? null };
    fs.writeFileSync(asked, JSON.stringify(shown));
    exec({ program: POWERSHELL, args: [...START, asked, answered], mode: "quiet" });
    return answerIn(answered, dialog);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * The answer in the helper's answer file, or null when it holds none. The file is { button, text, option }: button the label
 * of the button pressed, or null when the window was closed with none (its close box), which is its last button, as Enter
 * alone is on the console: Cancel, the other answer of a yes or no, or a pause's only button. Or { noWindow: true }. A
 * button, an option or a text the dialog doesn't have is no answer: never read as a default.
 */
function answerIn(file, dialog) {
  let said;
  try {
    said = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return null;
  }
  if (typeof said !== "object" || said === null) return null;
  if (said.noWindow === true) return NO_WINDOW;
  if (!Object.hasOwn(said, "button")) return null;
  const button = said.button ?? dialog.buttons.at(-1);
  if (!dialog.buttons.includes(button)) return null;
  if (button === CANCEL) return pressed(dialog, button);
  switch (dialogKind(dialog)) {
    case "text":
      return typeof said.text === "string" ? pressed(dialog, button, said.text) : null;
    case "choice":
      return dialog.options.includes(said.option) ? pressed(dialog, button, said.option) : null;
    default:
      return pressed(dialog, button);
  }
}

/**
 * The winforms dialogs Adapter, given the host's exec: each dialog in a small window, shown by the helper in a PowerShell start
 * of its own, through exec, so the calls recorded include each dialog's start. When the helper gives no answer, that dialog and
 * every later one go to the console Adapter, for the rest of the run, and PowerShell is not started again: so a computer whose
 * policy refuses the helper still finishes in the black window. The no-window failure is the helper's answer when it started
 * but no window could be shown, or the console's after the fallback.
 */
export function winformsDialogs(exec) {
  let onConsole = null;
  return (dialog) => {
    checkDialog(dialog);
    if (!onConsole) {
      const answer = throughHelper(exec, dialog);
      if (answer) return answer;
      onConsole = consoleDialogs();
    }
    return onConsole(dialog);
  };
}
