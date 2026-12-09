import { useState } from "react";
import { Eraser } from "lucide-react";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { RemovalBody } from "@/components/strengths/removal-dialog";
import { useLeftovers } from "@/hooks/use-removal";
import { leftoversConfirm, leftoversWords } from "@/lib/close-out";

// Clear leftovers (ADR 0013): removals made before Remove deleted everything left records that name people no longer on the roster.
// The same body as Remove: counts them from the files, deletes only on the Manager's confirm, names the file that failed.

function LeftoversBody({ onClose }: { onClose: () => void }) {
  const removal = useLeftovers(true);
  return <RemovalBody heading={leftoversConfirm()} words={leftoversWords()} removal={removal} onClose={onClose} onDone={onClose} />;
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
