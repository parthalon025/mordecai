import { useId, useState } from "react";
import { ClipboardCopy, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Room } from "@/lib/boss-types";
import { fillDraftBrief, fillFixBrief } from "@/lib/copilot-briefs";
import { importRaid, type ImportErrors, type RaidTree } from "@/lib/raid-tree";
import { saveImportedRaid } from "@/lib/raid-store";
import { labelWord, midWord } from "@/lib/skin";

// The Copilot round trip (ADR 0007): copy a filled brief, paste the reply,
// copy the errors back. Pasted text is data only: it is parsed, never run or rendered as markup.

/** Longest paste read; a Raid in the x1.1 format is far shorter. */
export const MAX_PASTE = 60000;

export function download(text: string, file: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyOrSave(text: string, what: string, file: string): Promise<string> {
  try {
    if (!navigator.clipboard) throw new Error("no clipboard");
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied. Paste it into Copilot.`);
    return `${what} copied.`;
  } catch {
    download(text, file);
    toast.message(`Copying is blocked here, so ${what.toLowerCase()} was saved as ${file}.`);
    return `${what} saved as ${file}.`;
  }
}

export function CopilotRoundTrip({ room, names, onImported }: { room: Room; names: string[]; onImported: (history: RaidTree[]) => void }) {
  const ids = useId();
  const [notes, setNotes] = useState("");
  const [paste, setPaste] = useState("");
  const [last, setLast] = useState<{ text: string; errors: ImportErrors } | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const tooLong = paste.length > MAX_PASTE;
  const errs = last?.errors.issues.filter((i) => i.severity === "error").length ?? 0;
  const warns = (last?.errors.issues.length ?? 0) - errs;

  const copyBrief = async () => setStatus(await copyOrSave(fillDraftBrief({ category: room.category, pressures: room.pressures, notes }, names), "The Copilot brief", "copilot-brief-draft-raid.txt"));
  const copyErrors = async () => last && setStatus(await copyOrSave(fillFixBrief(last.errors, last.text, names), "The fix brief", "copilot-brief-fix-errors.txt"));

  const read = async () => {
    if (!paste.trim() || tooLong) return;
    const text = paste;
    const res = importRaid(text, { names });
    setLast({ text, errors: res.errors });
    for (const n of res.notes) toast.message(n);
    if (!res.tree) {
      setStatus(`Not imported: ${res.errors.issues.length} problem${res.errors.issues.length === 1 ? "" : "s"} in the shape. Use "Copy errors for Copilot" to get them fixed.`);
      return;
    }
    setBusy(true);
    try {
      const h = await saveImportedRaid(room.key, res.tree);
      onImported(h);
      setPaste("");
      const e = res.errors.issues.filter((i) => i.severity === "error").length;
      const w = res.errors.issues.length - e;
      setStatus(`Imported as draft version ${h.at(-1)!.version}, not locked. ${e} error${e === 1 ? "" : "s"}, ${w} warning${w === 1 ? "" : "s"}, shown on the cards.`);
    } catch {
      setStatus(`The ${midWord("raid")} could not be saved. Try again in a moment.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="group rounded-md border p-2 text-sm">
      <summary className="cursor-pointer font-medium">Draft with Copilot</summary>
      <div className="mt-2 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${ids}-notes`}>My notes for Copilot</Label>
          <Textarea id={`${ids}-notes`} value={notes} maxLength={2000} rows={3} onChange={(e) => setNotes(e.target.value)} aria-describedby={`${ids}-notes-help`} />
          <p id={`${ids}-notes-help`} className="text-xs text-muted-foreground">
            The brief carries the category, pressures, these notes and the {midWord("raid")} format. {labelWord("party")} names are removed; no votes or why text go in.
          </p>
          <Button type="button" size="sm" onClick={() => void copyBrief()}>
            <ClipboardCopy aria-hidden="true" className="size-4" /> Copy for Copilot
          </Button>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${ids}-paste`}>Paste {midWord("raid")}</Label>
          <Textarea
            id={`${ids}-paste`}
            value={paste}
            rows={4}
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(e) => setPaste(e.target.value)}
            aria-describedby={`${ids}-paste-help`}
            aria-invalid={tooLong || undefined}
          />
          <p id={`${ids}-paste-help`} className={tooLong ? "text-xs text-amber-300" : "text-xs text-muted-foreground"}>
            {tooLong ? `This is longer than ${MAX_PASTE.toLocaleString()} characters. Paste only the ${midWord("raid")}.` : "Paste Copilot's reply. Code fences and smart quotes are fine. An import is always an unlocked draft."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => void read()} disabled={!paste.trim() || tooLong || busy}>
              <ClipboardPaste aria-hidden="true" className="size-4" /> Check and import
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void copyErrors()} disabled={!last || last.errors.issues.length === 0}>
              <ClipboardCopy aria-hidden="true" className="size-4" /> Copy errors for Copilot
            </Button>
          </div>
          {last && !last.errors.ok && errs + warns > 0 && (
            <ul className="max-h-40 space-y-1 overflow-auto text-xs" aria-label="Problems in the last paste">
              {last.errors.issues.slice(0, 20).map((i, k) => (
                <li key={k} className={i.severity === "error" ? "text-red-300" : "text-amber-300"}>
                  <span className="font-mono">{i.path}</span>: {i.message}
                </li>
              ))}
              {last.errors.issues.length > 20 && <li className="text-muted-foreground">and {last.errors.issues.length - 20} more, all in the fix brief.</li>}
            </ul>
          )}
        </div>
      </div>
      <p role="status" aria-live="polite" className="mt-2 text-xs">
        {status}
      </p>
    </details>
  );
}
