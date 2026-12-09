// Getting a text onto the person's clipboard, and telling them the truth about it.
//
// Mordecai always runs inside a host iframe (the Cowork preview, Copilot Studio, the local host page). A frame the host
// has not handed the clipboard to is refused by navigator.clipboard.writeText (permissions policy), so every "Copy"
// button used to fail there. The old way, a "copy" event plus document.execCommand("copy"), still works inside the same
// click, so the tries run in this order:
//   1. the async write, only when the frame's permissions policy lets it (calling it when blocked logs a policy violation);
//   2. the copy event: a listener puts the text on the event's clipboardData, then execCommand("copy") fires it;
//   3. "manual": the caller shows the text selected in a box for the person to copy by hand.
// "copied" means the text verifiably reached the clipboard: writeText resolved, or the copy event ran and execCommand
// agreed. Anything less is "manual", never a guess. The copy event is used instead of select-and-execCommand on a hidden
// textarea because inside a modal dialog the focus trap pulls focus off the textarea and execCommand still returns true
// while copying nothing.
//
// Interface rules:
//   - Call copyText from the click handler with nothing awaited before it: user activation lapses a few seconds after the
//     click, and the copy event needs it. With the async write off, copyText runs the copy event before it returns.
//   - copyText never throws.
//
// The seam is ClipboardPort. Adapters: browserClipboard (the app) and the fakes in tests/gen/copy-text.ts.

export type CopyOutcome = "copied" | "manual";

/** The clipboard as copyText needs it. */
export interface ClipboardPort {
  /** Whether the async write may be tried here: it exists and the frame's permissions policy does not forbid it. */
  asyncAllowed(): boolean;
  writeText(text: string): Promise<void>;
  /** The copy-event way. True only if the text reached the clipboard. */
  copyEvent(text: string): boolean;
}

export async function copyText(text: string, port: ClipboardPort = browserClipboard): Promise<CopyOutcome> {
  let tryAsync = false;
  try {
    tryAsync = port.asyncAllowed();
  } catch {
    /* a policy check that fails is read as "not allowed" */
  }
  if (tryAsync) {
    try {
      await port.writeText(text);
      return "copied";
    } catch {
      /* refused at run time (a denied permission, a blocked frame): the old way still works in this click */
    }
  }
  try {
    return port.copyEvent(text) ? "copied" : "manual";
  } catch {
    return "manual";
  }
}

/** What the person is told. Never says "copied" unless it was. */
export interface CopyNotice {
  /** The success toast; none when the person has to copy by hand (the text box says so). */
  toast?: { title: string; description?: string };
  /** One line for a status region. */
  status: string;
}

/** `what` is a noun phrase with its article, such as "The Copilot brief"; `hint` says what to do next, such as "Paste it into Copilot.". */
export function copyNotice(outcome: CopyOutcome, what: string, hint?: string): CopyNotice {
  if (outcome === "copied") return { toast: { title: `${what} copied.`, description: hint }, status: `${what} copied.` };
  return { status: `Copying is blocked here. Copy ${what.charAt(0).toLowerCase()}${what.slice(1)} by hand from the box below.` };
}

/** Label of the box that shows the text to copy by hand. */
export const MANUAL_LABEL = "Copying is blocked here. Select the text below and press Ctrl+C (Cmd+C on a Mac).";

/* ---------------- The browser adapter ---------------- */

export interface CopyEventLike {
  clipboardData: { setData(type: string, data: string): void } | null;
  preventDefault(): void;
}
interface PolicyLike {
  allowsFeature(feature: string): boolean;
}
/** The parts of the browser the adapter reads; tests pass fakes. */
export interface BrowserEnv {
  navigator?: { clipboard?: { writeText(text: string): Promise<void> } };
  document?: {
    permissionsPolicy?: PolicyLike;
    featurePolicy?: PolicyLike;
    addEventListener(type: "copy", listener: (e: CopyEventLike) => void, capture: boolean): void;
    removeEventListener(type: "copy", listener: (e: CopyEventLike) => void, capture: boolean): void;
    execCommand(command: string): boolean;
  };
}

export function browserClipboardFor(env: BrowserEnv): ClipboardPort {
  return {
    asyncAllowed() {
      if (typeof env.navigator?.clipboard?.writeText !== "function") return false;
      const policy = env.document?.permissionsPolicy ?? env.document?.featurePolicy;
      // Only an explicit "no" blocks: a browser that cannot report the policy is still worth a try.
      return policy?.allowsFeature("clipboard-write") !== false;
    },
    writeText(text) {
      const clipboard = env.navigator?.clipboard;
      return clipboard ? clipboard.writeText(text) : Promise.reject(new Error("no clipboard"));
    },
    copyEvent(text) {
      const doc = env.document;
      if (!doc) return false;
      let supplied = false;
      const onCopy = (e: CopyEventLike) => {
        if (!e.clipboardData) return;
        e.clipboardData.setData("text/plain", text);
        e.preventDefault();
        supplied = true;
      };
      doc.addEventListener("copy", onCopy, true);
      try {
        // execCommand alone can say yes and copy nothing; the listener having run is the proof.
        return doc.execCommand("copy") && supplied;
      } catch {
        return false;
      } finally {
        doc.removeEventListener("copy", onCopy, true);
      }
    },
  };
}

/** The live browser. Reads navigator and document when used, never when imported (the logic suites run in node). */
export const browserClipboard: ClipboardPort = browserClipboardFor({
  get navigator() {
    return typeof navigator === "undefined" ? undefined : navigator;
  },
  get document() {
    return typeof document === "undefined" ? undefined : (document as unknown as BrowserEnv["document"]);
  },
});
