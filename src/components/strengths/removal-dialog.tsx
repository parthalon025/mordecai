import { useState } from "react";
import { toast } from "sonner";
import { AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ConnectorErrorState, LoadingState } from "@/components/states";
import type { Removal } from "@/hooks/use-removal";
import { removalLines, type RemovalRun, type RemovalWords } from "@/lib/close-out";

// The one body Remove and Clear leftovers share (ADR 0013): lists what will go, counted from the files, before anything is deleted;
// deletes only on the Manager's confirm; names the file that failed and lets the Manager run it again to finish; says when the files
// couldn't be read and nothing was deleted. Each dialog gives its own heading and words.

const ALERT = "rounded-md border border-destructive/50 p-2 text-destructive";

export function RemovalBody({
  heading,
  words,
  removal,
  smallPrint,
  onClose,
  onDone,
}: {
  heading: { title: string; description: string };
  words: RemovalWords;
  removal: Removal;
  smallPrint?: string;
  onClose: () => void;
  /** After every file went; the toast is already up. */
  onDone: () => void;
}) {
  const { plan, run } = removal;
  const [last, setLast] = useState<RemovalRun | null>(null);
  const [unread, setUnread] = useState(false);
  const lines = plan.data ? removalLines(plan.data) : [];
  const nothing = !!plan.data && plan.data.files.length === 0;

  function confirm() {
    setUnread(false);
    run.mutate(undefined, {
      onSuccess: (result) => {
        setLast(result);
        if (!result.done) return;
        toast.success(words.done.title, { description: words.done.description });
        onDone();
      },
      onError: (err) => {
        console.error("removal failed: files could not be read", err);
        setUnread(true);
      },
    });
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{heading.title}</AlertDialogTitle>
        <AlertDialogDescription>{heading.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="min-w-0 space-y-3 text-sm">
        {plan.isPending && <LoadingState rows={2} />}
        {plan.isError && <ConnectorErrorState error={plan.error} connector="OneDrive" className="py-4" />}
        {plan.data && words.notice && <p className="text-muted-foreground">{words.notice}</p>}
        {nothing && <p>{words.nothing}</p>}
        {lines.length > 0 && (
          <>
            <p className="font-medium">{words.lead}</p>
            <ul className="list-disc space-y-1 pl-5" aria-label={words.listName}>
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        {last && !last.done && (
          <p role="alert" className={ALERT}>
            {words.failure(last)}
          </p>
        )}
        {unread && (
          <p role="alert" className={ALERT}>
            {words.unread}
          </p>
        )}
        {smallPrint && <p className="text-xs text-muted-foreground">{smallPrint}</p>}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onClose}>{nothing ? "Close" : "Cancel"}</AlertDialogCancel>
        {!nothing && (
          <Button type="button" variant="destructive" onClick={confirm} disabled={run.isPending || !plan.data}>
            {run.isPending ? words.busy : words.action}
          </Button>
        )}
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
