import { useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { Mail, Send } from "lucide-react";
import { PdfExportButton } from "@/components/pdf-export-button";
import { ExportWhenSettled } from "@/components/export-when-settled";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  createPdfBlob,
  normalizePdfFileName,
  toSafePdfExportError,
  type PdfCaptureOptions,
  type PdfExportResult,
} from "@/lib/pdf-export";
import { connectorErrorMessage } from "@/lib/connector-error";
import { blobToBase64, parseRecipients, sendEmail } from "@/lib/email";
import { useMe } from "@/hooks/use-directory";
import { isPdfSizeError } from "@/lib/pdf-fit";

export interface PdfSource {
  targetRef: RefObject<HTMLElement | null>;
  fileName: string;
  options?: PdfCaptureOptions;
}

export interface EmailDraft {
  title: string;
  description: string;
  defaultTo: string;
  defaultSubject: string;
  defaultNote: string;
  buildHtml: (note: string, attached: boolean) => string;
  /** When set, the email can carry a PDF of this on-screen report. */
  pdf?: PdfSource;
  /** Extra options shown above the send button, like what to include. */
  extra?: ReactNode;
}

type Phase = "idle" | "pdf" | "sending";

// A capture fails with "target changed" when the page re-renders mid-export
// (an entrance animation finishing, or data refreshing). Wait and retry.
async function captureWithRetry(src: PdfSource): Promise<PdfExportResult> {
  for (let attempt = 0; ; attempt++) {
    const target = src.targetRef.current;
    if (!target) throw new Error("Nothing to export.");
    try {
      return await createPdfBlob(target, src.fileName, src.options);
    } catch (err) {
      const safe = toSafePdfExportError(err);
      if (attempt >= 2 || !safe || !/changed/i.test(safe.message)) throw err;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
}

function SendForm({ draft, onDone }: { draft: EmailDraft; onDone: () => void }) {
  const me = useMe();
  const [to, setTo] = useState(draft.defaultTo);
  const [cc, setCc] = useState("");
  const [ccMe, setCcMe] = useState(false);
  const [subject, setSubject] = useState(draft.defaultSubject);
  const [note, setNote] = useState(draft.defaultNote);
  const [attach, setAttach] = useState(!!draft.pdf);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const myMail = me.data?.mail ?? "";
  const toParsed = parseRecipients(to);
  const ccParsed = parseRecipients([cc, ccMe ? myMail : ""].filter(Boolean).join(";"));
  const toError =
    toParsed.invalid.length > 0
      ? `Not a valid email address: ${toParsed.invalid.join(", ")}`
      : toParsed.valid.length === 0
        ? "Add at least one recipient."
        : null;
  const ccError = ccParsed.invalid.length > 0 ? `Not a valid email address: ${ccParsed.invalid.join(", ")}` : null;
  const busy = phase !== "idle";
  const canSend = !toError && !ccError && subject.trim().length > 0 && !busy;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!canSend) return;
    setError(null);
    let stage: "pdf" | "send" = "send";
    try {
      let attachment: { name: string; base64: string } | undefined;
      if (attach && draft.pdf) {
        stage = "pdf";
        setPhase("pdf");
        const pdf = await captureWithRetry(draft.pdf);
        attachment = { name: normalizePdfFileName(draft.pdf.fileName), base64: await blobToBase64(pdf.blob) };
      }
      stage = "send";
      setPhase("sending");
      await sendEmail({
        to: toParsed.valid,
        cc: ccParsed.valid,
        subject: subject.trim(),
        html: draft.buildHtml(note, !!attachment),
        attachment,
      });
      toast.success("Message delivered", { description: `Email sent to ${toParsed.valid.join(", ")}` });
      onDone();
    } catch (err) {
      console.error("share email failed", err);
      const safe = stage === "pdf" ? toSafePdfExportError(err) : null;
      setError(
        stage === "pdf"
          ? safe && isPdfSizeError(safe.message)
            ? "This page is too long to turn into a PDF. Uncheck Attach PDF and send; the email still carries the summary."
            : "Couldn't create the PDF attachment. Try again, or send without it."
          : connectorErrorMessage(err, "Outlook"),
      );
    } finally {
      setPhase("idle");
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="share-to">To</Label>
        <Input
          id="share-to"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="name@contoso.com; another@contoso.com"
          aria-invalid={touched && !!toError}
          aria-describedby={touched && toError ? "share-to-error" : undefined}
          autoComplete="off"
        />
        {touched && toError && (
          <p id="share-to-error" className="text-xs font-medium text-destructive">
            {toError}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="share-cc">Cc</Label>
        <Input
          id="share-cc"
          value={cc}
          onChange={(e) => setCc(e.target.value)}
          aria-invalid={!!ccError}
          aria-describedby={ccError ? "share-cc-error" : undefined}
          autoComplete="off"
        />
        {ccError && (
          <p id="share-cc-error" className="text-xs font-medium text-destructive">
            {ccError}
          </p>
        )}
        {myMail && (
          <div className="flex items-center gap-2 pt-1">
            <Checkbox id="share-cc-me" checked={ccMe} onCheckedChange={(v) => setCcMe(v === true)} />
            <Label htmlFor="share-cc-me" className="font-normal">
              Cc me ({myMail})
            </Label>
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="share-subject">Subject</Label>
        <Input id="share-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="share-note">Message</Label>
        <Textarea id="share-note" rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {draft.extra}
      {draft.pdf && (
        <div className="flex items-center gap-2">
          <Checkbox id="share-attach" checked={attach} onCheckedChange={(v) => setAttach(v === true)} />
          <Label htmlFor="share-attach" className="font-normal">
            Attach PDF ({normalizePdfFileName(draft.pdf.fileName)})
          </Label>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || (touched && !canSend)}>
          <Send aria-hidden="true" className="size-4" />
          {phase === "pdf" ? "Creating PDF…" : phase === "sending" ? "Sending…" : "Send"}
        </Button>
      </DialogFooter>
      {busy && (
        <p role="status" className="sr-only">
          {phase === "pdf" ? "Creating the PDF attachment" : "Sending the email"}
        </p>
      )}
    </form>
  );
}

/** An email button plus its compose dialog (sent from the user's own Outlook). */
export function EmailButton({
  label,
  draft,
  variant = "outline",
  size,
  icon = true,
}: {
  label: ReactNode;
  draft: EmailDraft;
  variant?: "outline" | "default" | "secondary" | "ghost";
  size?: "sm" | "default";
  icon?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => {
          setSession((s) => s + 1);
          setOpen(true);
        }}
      >
        {icon && <Mail aria-hidden="true" className="size-4" />}
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{draft.title}</DialogTitle>
            <DialogDescription>{draft.description}</DialogDescription>
          </DialogHeader>
          <SendForm key={session} draft={draft} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Download a PDF of the on-screen report, or email it with a summary. */
export function ShareActions({ emailLabel, draft }: { emailLabel: string; draft: EmailDraft & { pdf: PdfSource } }) {
  return (
    <div className="flex flex-wrap items-start gap-2" data-pdf-exclude>
      <ExportWhenSettled>
        <PdfExportButton targetRef={draft.pdf.targetRef} fileName={draft.pdf.fileName} options={draft.pdf.options}>
          Download PDF
        </PdfExportButton>
      </ExportWhenSettled>
      <EmailButton label={emailLabel} draft={draft} />
    </div>
  );
}
