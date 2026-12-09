import { AlertDialog } from "@/components/ui/alert-dialog";
import { RemovalBody } from "@/components/strengths/removal-dialog";
import { useDirectoryResolution } from "@/hooks/use-directory";
import { useRemoval } from "@/hooks/use-removal";
import { removalWords } from "@/lib/close-out";
import { removeConfirm } from "@/lib/crawler-sheet";
import type { Person } from "@/lib/roster";

// Remove on a Crawler's page (ADR 0013), in the body it shares with Clear leftovers. The Profile stays until every other file went.

function RemoveBody({ person, onClose, onRemoved }: { person: Person; onClose: () => void; onRemoved: () => void }) {
  const { smallPrint, ...heading } = removeConfirm(person);
  // Boss Room votes carry a sign-in address, so the lookup answers first: a vote of theirs is never mistaken for someone else's.
  // Without one (the lookup failed, found no one or found several) Remove still runs, and the dialog says their answers stay.
  const lookup = useDirectoryResolution(person.name);
  const mail = !lookup.isPending && lookup.data?.status === "found" ? lookup.data.person.mail : "";
  const removal = useRemoval({ names: [person.name], mails: mail ? [mail] : [] }, !lookup.isPending);
  return <RemovalBody heading={heading} words={removalWords(person.name, { mailKnown: !!mail })} removal={removal} smallPrint={smallPrint} onClose={onClose} onDone={onRemoved} />;
}

/** The Remove dialog for one Crawler. Its counts are read from the files each time it opens. */
export function RemoveCrawlerDialog({ person, open, onOpenChange, onRemoved }: { person: Person; open: boolean; onOpenChange: (open: boolean) => void; onRemoved: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {open && <RemoveBody person={person} onClose={() => onOpenChange(false)} onRemoved={onRemoved} />}
    </AlertDialog>
  );
}
