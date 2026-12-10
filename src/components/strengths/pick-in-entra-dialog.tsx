import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EntraPicker, escapeClosesResults } from "@/components/strengths/entra-picker";
import { useRosterChanges } from "@/hooks/use-team-data";
import { PICK_ACTION, pickRefusal } from "@/lib/crawler-sheet";
import { saveError } from "@/lib/crawler-intake";
import { storedIdentity, type Person } from "@/lib/roster";
import type { DirectoryPerson } from "@/lib/directory";
import { fill } from "@/lib/skin";

// The Crawler page's "Pick in Entra ID": links an unlinked Crawler to the person picked, through the link write (which re-reads the roster
// and refuses an entry already linked or a person another entry holds). It never renames the Crawler.

export function PickInEntraDialog({ person, open, onOpenChange }: { person: Person; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" onEscapeKeyDown={escapeClosesResults}>
        <DialogHeader>
          <DialogTitle>{PICK_ACTION}</DialogTitle>
          <DialogDescription>{`Pick who ${person.name} is in Entra ID. ${fill("Their name in your {party} stays as it is.")}`}</DialogDescription>
        </DialogHeader>
        {open && <PickBody person={person} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function PickBody({ person, onDone }: { person: Person; onDone: () => void }) {
  const { link } = useRosterChanges();
  const [search, setSearch] = useState(person.name);
  const [pick, setPick] = useState<DirectoryPerson | null>(null);
  const [refusal, setRefusal] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pick) return;
    setRefusal("");
    link.mutate(
      { name: person.name, identity: storedIdentity(pick) },
      {
        onSuccess: (result) => {
          if (result !== "linked") return setRefusal(pickRefusal(result, pick.displayName));
          toast.success(`${person.name} is linked to ${pick.displayName} in Entra ID.`);
          onDone();
        },
        onError: (err) => {
          console.error("link to Entra ID failed", err);
          setRefusal(saveError(err));
        },
      },
    );
  }

  return (
    <form onSubmit={onSubmit} className="min-w-0 space-y-4">
      <EntraPicker
        autoFocus
        search={search}
        pick={pick}
        onSearch={(t) => {
          setSearch(t);
          setRefusal("");
        }}
        onPick={(p) => {
          setPick(p);
          setRefusal("");
        }}
        onChange={() => {
          setPick(null);
          setRefusal("");
        }}
      />
      {refusal && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm">
          {refusal}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!pick || link.isPending}>
          {link.isPending ? "Linking…" : "Link"}
        </Button>
      </DialogFooter>
    </form>
  );
}
