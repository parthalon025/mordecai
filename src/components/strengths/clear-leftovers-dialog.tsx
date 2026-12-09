import { useState } from "react";
import { Eraser } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ConnectorErrorState, LoadingState } from "@/components/states";
import { useClearLeftovers, useLeftovers } from "@/hooks/use-team-data";
import { leftoversFailure, removalLines, type RemovalRun } from "@/lib/close-out";
import { fill } from "@/lib/skin";

// Clear leftovers (ADR 0013): removals made before Remove deleted everything left records that name people no longer on the roster.
// Counts them from the files, deletes only on the Manager's confirm, and names the file that failed so the Manager can run it again.

function LeftoversBody({ onClose }: { onClose: () => void }) {
  const plan = useLeftovers(true);
  const clear = useClearLeftovers();
  const [last, setLast] = useState<RemovalRun | null>(null);
  const [unread, setUnread] = useState(false);
  const lines = plan.data ? removalLines(plan.data) : [];
  const nothing = !!plan.data && plan.data.files.length === 0;

  function confirm() {
    setUnread(false);
    clear.mutate(undefined, {
      onSuccess: (run) => {
        setLast(run);
        if (!run.done) return;
        toast.success("Leftovers cleared", { description: fill("Nothing in your files names anyone who has left the {party}.") });
        onClose();
      },
      onError: (err) => {
        console.error("clear leftovers failed: files could not be read", err);
        setUnread(true);
      },
    });
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Clear leftovers from earlier removals?</AlertDialogTitle>
        <AlertDialogDescription>
          {fill("Records that still name someone who is no longer on the {party} are deleted from your files. It can't be undone. Anything that names only people still on it stays.")}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="min-w-0 space-y-3 text-sm">
        {plan.isPending && <LoadingState rows={2} />}
        {plan.isError && <ConnectorErrorState error={plan.error} connector="OneDrive" className="py-4" />}
        {nothing && <p>Nothing to clear.</p>}
        {lines.length > 0 && (
          <>
            <p className="font-medium">This clears:</p>
            <ul className="list-disc space-y-1 pl-5" aria-label="What this clears">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        {last && !last.done && (
          <p role="alert" className="rounded-md border border-destructive/50 p-2 text-destructive">
            {leftoversFailure(last)}
          </p>
        )}
        {unread && (
          <p role="alert" className="rounded-md border border-destructive/50 p-2 text-destructive">
            Couldn't read your files in OneDrive. Nothing was cleared. Try again.
          </p>
        )}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onClose}>{nothing ? "Close" : "Cancel"}</AlertDialogCancel>
        {!nothing && (
          <Button type="button" variant="destructive" onClick={confirm} disabled={clear.isPending || !plan.data}>
            {clear.isPending ? "Clearing…" : "Clear"}
          </Button>
        )}
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

/** The Party overview's action for what earlier removals left behind. Its counts are read from the files each time it opens. */
export function ClearLeftoversButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Eraser aria-hidden="true" className="size-4" />
        Clear leftovers
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        {open && <LeftoversBody onClose={() => setOpen(false)} />}
      </AlertDialog>
    </>
  );
}
