import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ConnectorErrorState, LoadingState } from "@/components/states";
import { useDirectoryResolution } from "@/hooks/use-directory";
import { useRemovalPlan, useRosterChanges } from "@/hooks/use-team-data";
import { removalFailure, removalLines, type RemovalRun } from "@/lib/close-out";
import { removeConfirm } from "@/lib/crawler-sheet";
import type { Person } from "@/lib/roster";
import { fill } from "@/lib/skin";

// Remove on a Crawler's page (ADR 0013): lists what will go, counted from the files, before anything is deleted; deletes only on the
// Manager's confirm; names the file that failed, keeps the Profile, and lets the Manager run it again to finish.

function RemoveBody({ person, onClose, onRemoved }: { person: Person; onClose: () => void; onRemoved: () => void }) {
  const words = removeConfirm(person);
  // Boss Room votes carry a sign-in address, so the lookup answers first: a vote of theirs is never mistaken for someone else's.
  const lookup = useDirectoryResolution(person.name);
  const who = { names: [person.name], mails: lookup.data?.status === "found" ? [lookup.data.person.mail] : [] };
  const plan = useRemovalPlan(who, !lookup.isPending);
  const { remove } = useRosterChanges();
  const [last, setLast] = useState<RemovalRun | null>(null);
  const [unread, setUnread] = useState(false);
  const lines = plan.data ? removalLines(plan.data) : [];
  const nothing = !!plan.data && plan.data.files.length === 0;

  function confirm() {
    setUnread(false);
    remove.mutate(who, {
      onSuccess: (run) => {
        setLast(run);
        if (!run.done) return;
        toast.success(fill("{Crawler} removed"), { description: fill`Everything that named ${person.name} is gone, and they left the {party}.` });
        onRemoved();
      },
      onError: (err) => {
        console.error("remove failed: files could not be read", err);
        setUnread(true);
      },
    });
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{words.title}</AlertDialogTitle>
        <AlertDialogDescription>{words.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="min-w-0 space-y-3 text-sm">
        {plan.isPending && <LoadingState rows={2} />}
        {plan.isError && <ConnectorErrorState error={plan.error} connector="OneDrive" className="py-4" />}
        {nothing && <p>Nothing in your files names them.</p>}
        {lines.length > 0 && (
          <>
            <p className="font-medium">This removes:</p>
            <ul className="list-disc space-y-1 pl-5" aria-label="What this removes">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        {last && !last.done && (
          <p role="alert" className="rounded-md border border-destructive/50 p-2 text-destructive">
            {removalFailure(last)}
          </p>
        )}
        {unread && (
          <p role="alert" className="rounded-md border border-destructive/50 p-2 text-destructive">
            Couldn't read your files in OneDrive. Nothing was removed. Try again.
          </p>
        )}
        <p className="text-xs text-muted-foreground">{words.smallPrint}</p>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onClose}>Cancel</AlertDialogCancel>
        <Button type="button" variant="destructive" onClick={confirm} disabled={remove.isPending || !plan.data || nothing}>
          {remove.isPending ? "Removing…" : "Remove"}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

/** The Remove dialog for one Crawler. Its counts are read from the files each time it opens. */
export function RemoveCrawlerDialog({ person, open, onOpenChange, onRemoved }: { person: Person; open: boolean; onOpenChange: (open: boolean) => void; onRemoved: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {open && <RemoveBody person={person} onClose={() => onOpenChange(false)} onRemoved={onRemoved} />}
    </AlertDialog>
  );
}
