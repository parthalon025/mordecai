import { useMemo, useState } from "react";
import { Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DemandTable } from "@/components/boss/bestiary-table";
import { useBossSettings, useSharedRows } from "@/hooks/use-boss";
import { readShared, siteUrl, SourceError, SHARED_COLUMNS } from "@/lib/boss-sources";
import { newId } from "@/lib/boss-store";
import { combineShared } from "@/lib/boss-engine";
import type { RoomCategory } from "@/lib/boss-types";
import { midWord } from "@/lib/skin";

/** Opt in to a shared Bestiary list (totals only), and see demand across every Party that shares it. */
export function SharedBestiary({ category, role }: { category: RoomCategory | ""; role: string }) {
  const { boss, save } = useBossSettings();
  const shared = useSharedRows();
  const [site, setSite] = useState(boss.shared?.site ?? "");
  // wording-ok: the shared SharePoint list's default name, the same for every manager sharing it
  const [list, setList] = useState(boss.shared?.list ?? "Boss Rooms Bestiary");
  const [busy, setBusy] = useState(false);
  const view = useMemo(() => (shared.data ? combineShared(shared.data, category, role) : null), [shared.data, category, role]);
  const join = async () => {
    const url = siteUrl(site);
    if (!url) return void toast.error("Paste the site's link, like https://contoso.sharepoint.com/sites/your-site.");
    setBusy(true);
    try {
      await readShared(url, list.trim());
      await save({ shared: { site: url, list: list.trim(), party: boss.shared?.party || newId("party") } });
      toast.success("Joined. New session totals will be added, with no names.");
    } catch (e) {
      toast.error(e instanceof SourceError ? `${e.connection}: ${e.message}` : "SharePoint didn't respond. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="shared-best" className="space-y-2 rounded-lg border p-3 text-sm">
      <h4 id="shared-best" className="flex items-center gap-2 font-semibold">
        <Users aria-hidden="true" className="size-4" /> Combined {midWord("bestiary")} (other {midWord("party", true)})
      </h4>
      {!boss.shared ? (
        <>
          <p className="text-muted-foreground">
            Optional. Add your session totals to a SharePoint list shared with other managers, to see what the work calls on across {midWord("party", true)} and to use the Consensus reference. Only totals go there: no names, answers or why lines. Someone creates the list once, with these columns: {SHARED_COLUMNS.join(", ")}.
          </p>
          <div className="grid gap-2 md:grid-cols-[1fr_14rem_auto] md:items-end">
            <div className="space-y-1">
              <Label htmlFor="sh-site">Site link</Label>
              <Input id="sh-site" value={site} onChange={(e) => setSite(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sh-list">List name</Label>
              <Input id="sh-list" value={list} onChange={(e) => setList(e.target.value)} />
            </div>
            <Button size="sm" variant="outline" onClick={() => void join()} disabled={busy || !site.trim()}>
              {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              Join
            </Button>
          </div>
        </>
      ) : shared.isError ? (
        <p role="alert" className="text-amber-300">
          SharePoint couldn't read the shared list. Check you still have access, then refresh.
        </p>
      ) : !view ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <>
          <p>
            {view.sessions} sessions from {view.parties} {midWord("party", view.parties !== 1)}.
          </p>
          <DemandTable rows={view.rows} caption={`Demand across every ${midWord("party")} sharing this list`} limit={10} />
          <Button size="sm" variant="ghost" onClick={() => void save({ shared: null })}>
            Stop adding my totals
          </Button>
        </>
      )}
    </section>
  );
}
