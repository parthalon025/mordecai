import { useId, useState } from "react";
import { ClipboardCopy, ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/copy-button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_PASTE } from "@/components/boss/copilot-round-trip";
import type { CompanyFile } from "@/lib/company-model";
import { fillCompanyFileBrief, readCompanyDraft } from "@/lib/copilot-briefs";

// The AI draft of the company file, through the Copilot round trip (ADR 0007): the Company admin copies a
// brief holding the company's own leadership documents, pastes Copilot's draft back, and it opens in the
// company file screen for review. Mordecai calls no AI. Pasted text is data only: it is parsed, never run
// or rendered as markup, and a draft with problems is never saved.

/** Longest documents text that goes into the brief. */
const MAX_DOCUMENTS = 40000;

/**
 * `onDraft` opens a draft in the company file screen; it resolves false when the Company admin keeps the
 * file they're editing instead.
 */
export function CompanyDraftCopilot({ onDraft }: { onDraft: (draft: CompanyFile) => Promise<boolean> }) {
  const ids = useId();
  const [documents, setDocuments] = useState("");
  const [paste, setPaste] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const tooLong = paste.length > MAX_PASTE;

  const check = async () => {
    if (!paste.trim() || tooLong) return;
    const read = readCompanyDraft(paste);
    if (!read.draft) {
      setProblems(read.problems);
      setStatus("The draft didn't open: there's no model in it to review. Ask Copilot again with the brief.");
      return;
    }
    setProblems([]);
    if (!(await onDraft(read.draft))) return;
    setPaste("");
    const n = read.problems.length;
    setStatus(
      n
        ? `The draft opened below for review, with ${n === 1 ? "one problem" : `${n} problems`} to fix before saving. Nothing is saved until you save it.`
        : "The draft opened below for review, with no problems. Nothing is saved until you save it.",
    );
  };

  return (
    <details className="rounded-lg border p-4 text-sm">
      <summary className="cursor-pointer font-medium">Draft with Copilot</summary>
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${ids}-docs`}>Our leadership documents</Label>
          <Textarea id={`${ids}-docs`} value={documents} maxLength={MAX_DOCUMENTS} rows={5} onChange={(e) => setDocuments(e.target.value)} aria-describedby={`${ids}-docs-help`} />
          <p id={`${ids}-docs-help`} className="text-xs text-muted-foreground">
            Paste the text of your company's own leadership documents: its principles, the practices behind them, and any performance conversation, support program or values. The
            brief carries this text and the company file format, nothing else.
          </p>
          <CopyButton
            size="sm"
            text={() => fillCompanyFileBrief(documents)}
            what="The Copilot brief"
            hint="Paste it into Copilot."
            file="copilot-brief-draft-company-file.txt"
            onOutcome={(_outcome, text) => setStatus(text)}
            disabled={!documents.trim()}
          >
            <ClipboardCopy aria-hidden="true" className="size-4" /> Copy for Copilot
          </CopyButton>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${ids}-paste`}>Paste Copilot's draft</Label>
          <Textarea
            id={`${ids}-paste`}
            value={paste}
            rows={5}
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(e) => setPaste(e.target.value)}
            aria-describedby={`${ids}-paste-help`}
            aria-invalid={tooLong || undefined}
          />
          <p id={`${ids}-paste-help`} className={tooLong ? "text-xs text-amber-300" : "text-xs text-muted-foreground"}>
            {tooLong
              ? `This is longer than ${MAX_PASTE.toLocaleString()} characters. Paste only the company file.`
              : "Paste Copilot's reply. Code fences and smart quotes are fine. The draft opens below for you to review; nothing is saved until you save it."}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void check()} disabled={!paste.trim() || tooLong}>
            <ClipboardPaste aria-hidden="true" className="size-4" /> Check the draft
          </Button>
          {problems.length > 0 && (
            <ul aria-label="Problems in the pasted draft" className="list-disc space-y-1 pl-5 text-xs break-words text-amber-300">
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-xs">
        {status}
      </p>
    </details>
  );
}
