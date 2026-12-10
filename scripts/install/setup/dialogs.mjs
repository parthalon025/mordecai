// The Manager Seam (ADR 0016): the host's dialogs Interface, its contract, and its console Adapter.
//
// dialogs(dialog) returns an answer: one function. Every Adapter satisfies the same contract, and tests/tools/dialogs.test.mjs
// holds them to it: console (here), scripted (tests/installer/scripted-dialogs.mjs, for tests), and later winforms and osascript.
// - A dialog: { id, text, buttons, caution?, field?: { default? }, options? }. The id is stable: tests answer by it. buttons are
//   one or two labels, the main one first; a dialog offers Cancel by listing CANCEL second. A question has a text field, with
//   an optional default, or options to choose from, the first the default; never both, and nothing but Cancel beside its main
//   button. checkDialog refuses any other dialog, naming it. caution asks for the caution tone (the console has none).
// - An answer: { button } for the button pressed, with text (the field's) or option (the one chosen); { button: null } for
//   Cancel; NO_WINDOW, { noWindow: true }, when no window could be shown, so no one could answer: a failure, never Cancel.
// - A field starts out holding its default, so an empty answer comes back as the default (as the empty text when it has none),
//   and no option chosen comes back as the first option. pressed() builds every Adapter's answer, so this holds for all of them.
// - No Adapter cleans an answer: typed text comes back as typed, without its line ending. The setup Module's one cleaning rule
//   applies to the answer.
import { Buffer } from "node:buffer";
import fs from "node:fs";
import process from "node:process";
import tty from "node:tty";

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
    throw new TypeError(`The dialog "${id}" can't be shown: ${why}.`);
  };
  const labels = (list) => Array.isArray(list) && list.every((label) => typeof label === "string" && label) && new Set(list).size === list.length;
  if (typeof id !== "string" || !id) refuse("it has no id");
  if (typeof text !== "string") refuse("it has no text");
  if (!labels(buttons) || buttons.length < 1 || buttons.length > 2) refuse("it needs one or two buttons, each named once");
  if (buttons[0] === CANCEL) refuse("Cancel is never its first button");
  if (caution !== undefined && typeof caution !== "boolean") refuse("its caution tone is on or off");
  if (field !== undefined && (typeof field !== "object" || field === null || (field.default !== undefined && typeof field.default !== "string"))) {
    refuse("its field's default is a text");
  }
  if (options !== undefined && (!labels(options) || options.length < 1)) refuse("its options are texts, each named once");
  if (field && options) refuse("it has a field or options, not both");
  if ((field || options) && buttons.length > 1 && buttons[1] !== CANCEL) refuse("a question's second button is Cancel");
}

/**
 * The answer to a dialog whose button the Manager pressed, with what they entered: the text typed in the field, or the
 * option chosen. A field starts out holding its default, so an empty answer comes back as the default (as the empty text when
 * the field has none).
 */
export function pressed(dialog, button, entered = "") {
  if (button === CANCEL) return { button: null };
  if (dialog.field) return { button, text: entered || (dialog.field.default ?? "") };
  if (dialog.options) return { button, option: entered || dialog.options[0] };
  return { button };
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

/** What the console prints for a dialog: its words, then the prompt the no-PowerShell route gives that kind of question today. */
function consolePrompt({ text, buttons, field, options }) {
  // A numbered choice, the first option the default.
  if (options) return `\n${text}\n${options.map((option, i) => `  ${i + 1}  ${option}\n`).join("")}Type ${numbersTaken(options.length)} [1]: `;
  // Text with a default: the default in brackets.
  if (field) return `\n${text}${field.default ? ` [${field.default}]` : ""}: `;
  // Yes or no: two buttons.
  if (buttons.length > 1) return `\n${text} Press Y and Enter for yes, or just Enter for no: `;
  return `\n${text}\nPress Enter to go on. `;
}

/**
 * The answer a typed line gives to a dialog. As today, a question (a field or options) is always answered with its main
 * button: the console offers no Cancel there. A yes or no question's second button, Cancel or another, is its no.
 */
function consoleAnswer(dialog, line) {
  const [main, other] = dialog.buttons;
  // A number that names no option chooses the default, as today.
  if (dialog.options) return pressed(dialog, main, dialog.options.find((_, i) => String(i + 1) === line.trim()));
  if (dialog.field) return pressed(dialog, main, line);
  if (other !== undefined) return pressed(dialog, /^y(es)?$/i.test(line.trim()) ? main : other);
  return pressed(dialog, main);
}

/** The console dialogs Adapter: each dialog is asked as the no-PowerShell route asks it, in the words and prompts it uses today. */
export function consoleDialogs() {
  return (dialog) => {
    checkDialog(dialog);
    process.stdout.write(consolePrompt(dialog));
    const line = readLine();
    return line === null ? NO_WINDOW : consoleAnswer(dialog, line);
  };
}
