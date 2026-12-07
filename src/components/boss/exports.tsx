import { useId, useState } from "react";
import { FileLock2, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteAllWhy } from "@/components/boss/why-text";
import { Disclosure } from "@/components/strengths/disclosure";
import { Private } from "@/components/strengths/private";
import { useGapData } from "@/hooks/use-boss-insights";
import { useBossSessions, useBossTotals, useGroupContext } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { developmentPlan } from "@/lib/boss-engine";
import { downloadWorkbook, privateWorkbook, shareWorkbook } from "@/lib/boss-export";
import { useLive } from "@/lib/boss-live";
import { todayIso } from "@/lib/development";
import { W } from "@/lib/boss-words";
import { productName } from "@/lib/skin";

export function ExportsPanel() {
  const data = useGapData(false);
  const totals = useBossTotals();
  const sessions = useBossSessions();
  const group = useGroupContext();
  const { guild } = useScope();
  const [withWhy, setWithWhy] = useState(false);
  const whyId = useId();
  if (!data) return null;
  const share = () => {
    const plan = developmentPlan(data.rows, data.people, () => null);
    const keys = new Set((sessions.data ?? []).filter((s) => !guild || s.group.key === guild.key).map((s) => s.totalsKey));
    return shareWorkbook({
      partyLabel: guild ? W("guild") : W("party"),
      today: todayIso(),
      bestiary: data.b,
      gaps: data.rows,
      domains: data.domains,
      plan,
      totals: (totals.data ?? []).filter((t) => keys.has(t.key.split(":")[0])),
    });
  };
  return (
    <Disclosure id="boss-exports" title="Exports" headingLevel={3} summary="A Share workbook (totals only) and a Private one (why text only if you include it).">
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => {
            // wording-ok: the downloaded file keeps its name under every Skin
            downloadWorkbook(share(), `Boss Rooms summary ${todayIso()}.xlsx`);
            toast.success("Share workbook downloaded. It has totals only: no names or answers.");
          }}
        >
          <FileSpreadsheet aria-hidden="true" className="size-4" /> Share export (totals only)
        </Button>
        <Private label="Private export" compact>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const wb = privateWorkbook({ today: todayIso(), sessions: sessions.data ?? [], nameOf: group.nameOf, live: useLive.getState().responses, includeWhy: withWhy }, share());
                // wording-ok: the downloaded file keeps its name under every Skin
                downloadWorkbook(wb, `Confidential Boss Rooms ${todayIso()}.xlsx`);
                if (withWhy) toast.message(`Private workbook downloaded with why text. Deleting why text in ${productName()} does not delete this file.`);
                setWithWhy(false);
              }}
            >
              <FileLock2 aria-hidden="true" className="size-4" /> Private export (confidential)
            </Button>
            <span className="inline-flex items-center gap-2 text-sm">
              <Checkbox id={whyId} checked={withWhy} onCheckedChange={(v) => setWithWhy(v === true)} />
              <label htmlFor={whyId}>Include why text in this export</label>
            </span>
          </div>
        </Private>
      </div>
      <Private label="Saved why text" compact className="mt-3">
        <div className="mt-3">
          <DeleteAllWhy />
        </div>
      </Private>
    </Disclosure>
  );
}
