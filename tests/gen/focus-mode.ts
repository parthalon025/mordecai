// Focus mode: the pure focus state (one focus at a time, exits) and how each section looks.
import { focusReduce, focusLook, parseFocusSetting, FOCUS_IDLE, useFocusMode, type FocusEvent, type FocusState } from "@/lib/focus-mode";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const run = (evs: FocusEvent[], s: FocusState = FOCUS_IDLE) => evs.reduce(focusReduce, s);
const ON = { enabled: true, presenting: false };

/* ---------- Opening focuses; one focus at a time ---------- */
ok(run([{ type: "open", id: "a" }]).focused === "a", "opening a section focuses it");
ok(run([{ type: "open", id: "a" }, { type: "open", id: "b" }]).focused === "b", "opening another section moves the focus there");
ok(run([{ type: "open", id: "a" }, { type: "select", id: "card-1" }]).focused === "card-1", "selecting a card to edit moves the focus there");

/* ---------- Exits ---------- */
ok(run([{ type: "open", id: "a" }, { type: "close", id: "a" }]).focused === null, "closing the focused section clears the focus");
ok(run([{ type: "open", id: "a" }, { type: "close", id: "b" }]).focused === "a", "closing a different section keeps the focus");
ok(run([{ type: "open", id: "a" }, { type: "escape" }]).focused === null, "Esc clears the focus");
ok(run([{ type: "open", id: "a" }, { type: "show-all" }]).focused === null, "Show all clears the focus");
ok(run([{ type: "open", id: "a" }, { type: "navigate" }]).focused === null, "a new page clears the focus");
ok(run([{ type: "open", id: "a" }, { type: "select", id: "b" }]).focused === "b", "clicking a faded section moves the focus there");
const s = run([{ type: "open", id: "a" }]);
ok(focusReduce(s, { type: "open", id: "a" }) === s && focusReduce(FOCUS_IDLE, { type: "escape" }) === FOCUS_IDLE, "no-op events keep the same state");

/* ---------- Looks ---------- */
ok(focusLook(s, "a", ON) === "focused" && focusLook(s, "b", ON) === "faded", "the focused section is sharp, others fade");
ok(focusLook(FOCUS_IDLE, "a", ON) === "none", "nothing fades when nothing has focus");
ok(focusLook(s, "b", { enabled: true, presenting: true }) === "none", "nothing fades in Presenting mode");
ok(focusLook(s, "b", { enabled: false, presenting: false }) === "none", "setting off: nothing fades");

/* ---------- Setting ---------- */
ok(parseFocusSetting(undefined) && parseFocusSetting(true) && parseFocusSetting("x"), "the setting is on by default");
ok(!parseFocusSetting(false), "the setting turns off only when saved off");

/* ---------- Store ---------- */
{
  const st = useFocusMode.getState();
  st.dispatch({ type: "open", id: "a" });
  ok(useFocusMode.getState().focused === "a", "store: open focuses");
  st.setEnabled(false);
  ok(useFocusMode.getState().focused === null && !useFocusMode.getState().enabled, "store: turning the setting off clears the focus");
  st.setEnabled(true);
  ok(useFocusMode.getState().enabled, "store: turning it back on");
}

/* ---------- Generated sequences: the focus is always the last opened/selected id, or null after an exit ---------- */
{
  let seed = 11;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
  const ids = ["a", "b", "c", "card-1"];
  for (let t = 0; t < 500; t++) {
    let st: FocusState = FOCUS_IDLE, model: string | null = null;
    for (let i = 0; i < 12; i++) {
      const k = rnd(6), id = ids[rnd(ids.length)]!;
      const ev: FocusEvent = k === 0 ? { type: "open", id } : k === 1 ? { type: "select", id } : k === 2 ? { type: "close", id } : k === 3 ? { type: "escape" } : k === 4 ? { type: "show-all" } : { type: "navigate" };
      st = focusReduce(st, ev);
      if (ev.type === "open" || ev.type === "select") model = ev.id;
      else if (ev.type === "close") { if (model === ev.id) model = null; }
      else model = null;
      ok(st.focused === model, `sequence ${t} step ${i}: ${JSON.stringify(ev)}`);
      const faded = ids.filter((x) => focusLook(st, x, ON) === "faded").length;
      ok(faded === (st.focused === null ? 0 : ids.length - (ids.includes(st.focused) ? 1 : 0)), "at most one section is sharp while focused");
    }
  }
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
