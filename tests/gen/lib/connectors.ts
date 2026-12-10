// How a logic suite scripts the generated connector clients and reads what the app asked them.
//   connectors.answer("Office365UsersService", "MyProfile_V2", { success: true, data: { id: "me" } });
//   connectors.answer("OneDriveforBusinessService", "GetFileContentByPath", (path) => ({ success: true, data: "…" }));
//   await somethingTheAppDoes();
//   connectors.calls(); // [{ connector: "Office365UsersService", operation: "MyProfile_V2", args: [...] }, …] in call order
// `connector` is the generated client's exported name (the one src imports), `operation` its static method's name and `args`
// the arguments as the app passed them. An operation no suite scripted answers { success: false, error: { status: 404, message: "stub" } }
// (DEFAULT_ANSWER). The state lives for one suite's run (each suite is its own process); `reset()` clears it within a suite.
// runCallRows (below) runs the CMR pass's recorded rows over it: the four *-calls suites share it.
import { isDeepStrictEqual } from "node:util";
import { connectorScript, DEFAULT_ANSWER as DEFAULT } from "../stub/generated.mjs";

export type ConnectorCall = { connector: string; operation: string; args: unknown[] };
/** What an operation answers: a value, or a function of the call's arguments (it may return a promise, or throw to reject the call). */
export type ConnectorAnswer = unknown | ((...args: any[]) => unknown); // eslint-disable-line @typescript-eslint/no-explicit-any

export const DEFAULT_ANSWER = DEFAULT as { readonly success: false; readonly error: { readonly status: 404; readonly message: "stub" } };
export const connectors = connectorScript as {
  /** Sets what `connector`'s `operation` answers from now on, replacing an earlier answer for it. */
  answer(connector: string, operation: string, answer: ConnectorAnswer): void;
  /** Every call so far, across all connectors, in order. A copy: editing it never changes the log. */
  calls(): ConnectorCall[];
  /** Forgets every set answer and every logged call. */
  reset(): void;
};

/* ---------- Recorded rows: the CMR pass's literal tables (tests/gen/lib/fixtures/*-calls.ts) ---------- */

/** A connector call as a fixture records it: [connector, operation, arguments]. */
export type RecordedCall = readonly [connector: string, operation: string, args: readonly unknown[]];

/**
 * How a recorded row ends: what the function returns; the value it throws, compared as it is (`throws`); the message of the
 * Error it throws (`throwsError`); or only that it throws an Error (`throwsAnError`), for a message that carries a Skin word
 * the fixture keeps out.
 */
export type CallEnd = { returns: unknown } | { throws: unknown } | { throwsError: string } | { throwsAnError: true };

/**
 * One row of a recorded fixture: its scenario; what each operation answers ("<connector>.<operation>" -> answers in call order:
 * the nth call takes the nth answer and the last repeats, and an answer { rejects: value } makes the call itself reject with that
 * value, as a generated client that throws would); the calls expected, in order; and how it ends.
 */
export interface CallRow {
  scenario: string;
  answers: Readonly<Record<string, readonly unknown[]>>;
  calls: readonly RecordedCall[];
  ends: CallEnd;
}

/** A suite's check: counts it, and reports it when it fails. */
export type Ok = (cond: boolean, what: string) => void;

/** Silences console.error and console.warn (the app logs each failure it is handed); the function it returns puts them back. */
export function quiet(): () => void {
  const error = console.error, warn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  return () => { console.error = error; console.warn = warn; };
}

export interface CallRowOptions<R extends CallRow> {
  /**
   * Paces each scripted answer. It gets the answer as a function (which throws for { rejects }) and gives back what that gives.
   * directory-calls counts the lookups in flight together with it.
   */
  pace?: (answer: () => unknown) => Promise<unknown>;
  /** Runs before each row. */
  before?: (row: R) => void;
  /** Further checks on each row, after its calls and its end are checked. */
  after?: (row: R) => void;
}

const isRejection = (answer: unknown): answer is { rejects: unknown } => !!answer && typeof answer === "object" && "rejects" in answer;
const shown = (value: unknown) => (value instanceof Error ? `an Error saying ${JSON.stringify(value.message)}` : JSON.stringify(value));

/**
 * Runs recorded rows against the generated-client stand-in, in the order written. Each scenario is named once among `rows`. For
 * each row it forgets earlier answers and calls, scripts the row's answers, runs `go(row)` with the console quiet, and checks the
 * connector calls in order and how the row ends.
 */
export async function runCallRows<R extends CallRow>(rows: readonly R[], go: (row: R) => Promise<unknown>, ok: Ok, options: CallRowOptions<R> = {}): Promise<void> {
  const names = new Set<string>();
  for (const row of rows) {
    ok(!names.has(row.scenario), `the scenario is named once: ${row.scenario}`);
    names.add(row.scenario);

    connectors.reset();
    options.before?.(row);
    for (const [key, sequence] of Object.entries(row.answers)) {
      const [connector, operation] = key.split(".") as [string, string];
      let n = 0;
      connectors.answer(connector, operation, () => {
        const picked = sequence[Math.min(n++, sequence.length - 1)];
        const answer = () => { if (isRejection(picked)) throw picked.rejects; return picked; };
        return options.pace ? options.pace(answer) : answer();
      });
    }
    let returned: unknown, thrown: unknown, threw = false;
    const restore = quiet();
    try { returned = await go(row); } catch (e) { threw = true; thrown = e; }
    restore();

    const calls = connectors.calls().map((c) => [c.connector, c.operation, c.args]);
    ok(isDeepStrictEqual(calls, row.calls), `${row.scenario}: connector calls in order\n  want ${JSON.stringify(row.calls)}\n  got  ${JSON.stringify(calls)}`);
    const got = threw ? `threw ${shown(thrown)}` : `returned ${shown(returned)}`;
    const end = row.ends;
    if ("returns" in end) ok(!threw && isDeepStrictEqual(returned, end.returns), `${row.scenario}: returns ${shown(end.returns)} (${got})`);
    else if ("throwsError" in end) ok(threw && thrown instanceof Error && thrown.message === end.throwsError, `${row.scenario}: throws an Error saying ${JSON.stringify(end.throwsError)} (${got})`);
    else if ("throwsAnError" in end) ok(threw && thrown instanceof Error, `${row.scenario}: throws an Error (${got})`);
    else ok(threw && isDeepStrictEqual(thrown, end.throws), `${row.scenario}: throws ${shown(end.throws)} as it came (${got})`);
    options.after?.(row);
  }
}
