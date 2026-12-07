import { useState } from "react";
import { create } from "zustand";
import { MessageSquareX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/hooks/use-confirm";
import { useBossChanges, useBossSessions } from "@/hooks/use-boss";
import { CLEAR_FORM_STEPS, hasWhyText, reasonSummary, REASON_TAGS, sessionsWithWhy } from "@/lib/boss-why";
import type { Session } from "@/lib/boss-types";
import { productName } from "@/lib/skin";

// Saved why text: delete per Session or all at once, each followed by the
// guided "Clear Form responses" step (ADR 0010).

const useClearForm = create<{ open: boolean; what: string; show: (what: string) => void; close: () => void }>((set) => ({
  open: false,
  what: "",
  show: (what) => set({ open: true, what }),
  close: () => set({ open: false }),
}));

export const showClearFormStep = (what: string) => useClearForm.getState().show(what);

/** The guided step shown after every delete, so the original form answers go too. */
export function ClearFormDialog() {
  const { open, what, close } = useClearForm();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clear Form responses</DialogTitle>
          <DialogDescription>{what} {productName()} can't delete the original answers in Microsoft Forms. To delete them too:</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {CLEAR_FORM_STEPS.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <DialogFooter>
          <Button onClick={close}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reason tags for one Session (never quotes), and its per-Session delete. */
export function SessionWhyPanel({ s }: { s: Session }) {
  const confirm = useConfirm();
  const changes = useBossChanges();
  const sum = reasonSummary(s);
  const saved = hasWhyText(s);
  const counts = [...REASON_TAGS, "untagged" as const].filter((t) => sum.counts[t] > 0);
  return (
    <section aria-labelledby="why-text" className="rounded-xl border bg-card p-4 text-sm" data-testid="session-why">
      <h2 id="why-text" className="font-semibold">
        Why text and reason tags
      </h2>
      {sum.lines ? (
        <>
          <p className="text-muted-foreground">
            {sum.lines} why {sum.lines === 1 ? "line" : "lines"} tagged by fixed word rules; {sum.coverage}% carry a tag; {sum.matching} match their picks. Tags are rough and stay after the text is deleted.
          </p>
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Reason tag counts">
            {counts.map((t) => (
              <li key={t} className="rounded-full border px-2 py-0.5">
                {t}: {sum.counts[t]}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground">No why lines saved for this Session yet.</p>
      )}
      <p className="mt-2" role="status" aria-live="polite">
        {saved ? "Why text is saved privately for this Session until you delete it." : sum.lines ? "Why text for this Session is deleted. Tags are kept." : ""}
      </p>
      {saved && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          onClick={async () => {
            if (!(await confirm({ title: "Delete this Session's why text?", description: "The saved why lines are deleted from boss-sessions.json. Reason tags stay. Next, clear the Form responses.", destructive: true, confirmLabel: "Delete why text" }))) return;
            await changes.removeWhy.mutateAsync([s.id]);
            showClearFormStep(`This Session's why text is deleted from ${productName()}.`);
          }}
        >
          <MessageSquareX aria-hidden="true" className="size-4" /> Delete why text for this Session
        </Button>
      )}
    </section>
  );
}

/** "Delete all saved why text", with the count of Sessions holding text. */
export function DeleteAllWhy() {
  const confirm = useConfirm();
  const changes = useBossChanges();
  const sessions = useBossSessions();
  const [busy, setBusy] = useState(false);
  const n = sessionsWithWhy(sessions.data ?? []);
  return (
    <div className="space-y-1 text-sm" data-testid="why-delete-all">
      <p role="status" aria-live="polite">
        {n ? `${n} ${n === 1 ? "Session holds" : "Sessions hold"} saved why text. It stays until you delete it.` : "No Session holds saved why text."}
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={!n || busy}
        onClick={async () => {
          if (!(await confirm({ title: "Delete all saved why text?", description: `Why lines saved for ${n} ${n === 1 ? "Session" : "Sessions"} are deleted from boss-sessions.json. Reason tags stay. Next, clear the Form responses.`, destructive: true, confirmLabel: "Delete all" }))) return;
          setBusy(true);
          try {
            await changes.removeWhy.mutateAsync("all");
            showClearFormStep(`All saved why text is deleted from ${productName()}.`);
          } finally {
            setBusy(false);
          }
        }}
      >
        <MessageSquareX aria-hidden="true" className="size-4" /> Delete all saved why text
      </Button>
    </div>
  );
}
