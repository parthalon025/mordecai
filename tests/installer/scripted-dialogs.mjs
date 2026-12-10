// The scripted dialogs Adapter (ADR 0016), for tests: it answers each dialog by its id, and records every dialog shown.
import { checkDialog, NO_WINDOW, pressed } from "../../scripts/install/setup/dialogs.mjs";

/**
 * A dialogs function that answers from a script of what the Manager does at each dialog, by its id:
 *   { button: "<the button pressed>" }, with text: "<typed in the field>" or option: "<the option chosen>"
 *   { button: "Cancel" }   pressing Cancel, which answers no button
 *   { noWindow: true }     no window could be shown
 * The answer is the one every Adapter gives (pressed in dialogs.mjs): an empty text or no option chosen comes back as the
 * default. A dialog the script doesn't answer, an answer the dialog doesn't offer, or a dialog no Adapter can show fails the
 * test, naming the dialog: it throws, and since the flow under test may catch that throw and go on, it is also kept, so
 * dialogs.done(), which every test ends with, still fails naming it.
 * dialogs.shown() lists every dialog shown, in order, with its words and buttons; dialogs.unanswered() lists what went wrong.
 */
export function scriptedDialogs(script) {
  const shown = [];
  const problems = [];
  const fail = (error) => {
    problems.push(error.message);
    throw error;
  };
  const dialogs = (dialog) => {
    try {
      checkDialog(dialog);
    } catch (error) {
      fail(error);
    }
    shown.push(structuredClone(dialog));
    const { id, text, buttons, field, options } = dialog;
    if (!Object.hasOwn(script, id)) fail(new Error(`The script has no answer for the dialog "${id}", which said: ${text}`));
    const does = script[id];
    if (does.noWindow) return NO_WINDOW;
    const refuse = (what) => fail(new Error(`The script's answer for the dialog "${id}" ${what}.`));
    if (!buttons.includes(does.button)) refuse(`presses "${does.button}", but its buttons are ${buttons.map((b) => `"${b}"`).join(" and ")}`);
    if (does.text !== undefined && !field) refuse("types text, but it has no field");
    if (does.option !== undefined && !options?.includes(does.option)) refuse(`chooses "${does.option}", which it doesn't offer`);
    return pressed(dialog, does.button, does.text ?? does.option);
  };
  dialogs.shown = () => structuredClone(shown);
  dialogs.unanswered = () => [...problems];
  dialogs.done = () => {
    if (problems.length) throw new Error(`The script didn't answer every dialog:\n${problems.join("\n")}`);
  };
  return dialogs;
}
