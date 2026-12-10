// The scripted dialogs Adapter (ADR 0016), for tests: it answers each dialog by its id, and records every dialog shown.
import { checkDialog, NO_WINDOW, pressed } from "../../scripts/install/setup/dialogs.mjs";

/**
 * A dialogs function that answers from a script of what the Manager does at each dialog, by its id:
 *   { button: "<the button pressed>" }, with text: "<typed in the field>" or option: "<the option chosen>"
 *   { button: "Cancel" }   pressing Cancel, which answers no button
 *   { noWindow: true }     no window could be shown
 * The answer is the one every Adapter gives (pressed in dialogs.mjs): an empty text or no option chosen comes back as the
 * default. A dialog the script doesn't answer, or an answer the dialog doesn't offer, fails the test, naming the dialog.
 * dialogs.shown() lists every dialog shown, in order, with its words and buttons.
 */
export function scriptedDialogs(script) {
  const shown = [];
  const dialogs = (dialog) => {
    checkDialog(dialog);
    shown.push(structuredClone(dialog));
    const { id, text, buttons, field, options } = dialog;
    if (!Object.hasOwn(script, id)) throw new Error(`The script has no answer for the dialog "${id}", which said: ${text}`);
    const does = script[id];
    if (does.noWindow) return NO_WINDOW;
    const refuse = (what) => {
      throw new Error(`The script's answer for the dialog "${id}" ${what}.`);
    };
    if (!buttons.includes(does.button)) refuse(`presses "${does.button}", but its buttons are ${buttons.map((b) => `"${b}"`).join(" and ")}`);
    if (does.text !== undefined && !field) refuse("types text, but it has no field");
    if (does.option !== undefined && !options?.includes(does.option)) refuse(`chooses "${does.option}", which it doesn't offer`);
    return pressed(dialog, does.button, does.text ?? does.option);
  };
  dialogs.shown = () => structuredClone(shown);
  return dialogs;
}
