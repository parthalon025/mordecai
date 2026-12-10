import { useState } from "react";
import { useBestiary } from "@/hooks/use-boss-insights";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Disclosure } from "@/components/strengths/disclosure";
import { pct } from "@/components/boss/parts";
import { CATEGORY_IDS, CATEGORY_LABEL, ROLE_IDS, ROLE_LABEL } from "@/lib/boss-content";
import { DOMAINS } from "@/lib/roster";
import type { RoomCategory } from "@/lib/boss-types";
import { SharedBestiary } from "@/components/boss/shared";
import { DemandTable } from "@/components/boss/bestiary-table";
import { labelWord, midWord } from "@/lib/skin";

export function BestiaryPanel() {
  const [category, setCategory] = useState<RoomCategory | "">("");
  const [role, setRole] = useState("");
  const [bias, setBias] = useState(false);
  const b = useBestiary({ category, role, biasAdjusted: bias });
  const top = b?.rows.slice(0, 3).map((r) => r.theme) ?? [];
  return (
    <Disclosure
      id="boss-bestiary"
      title={`${labelWord("bestiary")} · what the work calls on`}
      headingLevel={3}
      summary={b && b.sessions ? `Top: ${top.join(", ")} · ${b.sessions} sessions, ${b.votes} votes · confidence ${b.confidence}` : `Run a session to start the ${midWord("bestiary")}.`}
    >
      <div className="mt-3 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="best-cat">Category</Label>
            <NativeSelect id="best-cat" value={category} onChange={(e) => setCategory(e.target.value as RoomCategory | "")}>
              <NativeSelectOption value="">All categories</NativeSelectOption>
              {CATEGORY_IDS.map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="best-role">Role</Label>
            <NativeSelect id="best-role" value={role} onChange={(e) => setRole(e.target.value)}>
              <NativeSelectOption value="">All roles</NativeSelectOption>
              {ROLE_IDS.map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {ROLE_LABEL[r]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={bias} onCheckedChange={setBias} /> Bias-adjusted (own {midWord("top5")} picks count half)
          </label>
        </div>
        {b && (
          <>
            <p className="text-sm">
              <span className="font-medium">Confidence: {b.confidence}</span> · {b.sessions} {b.sessions === 1 ? "session" : "sessions"}, {b.votes} votes. Sessions older than two quarters count half.
              {b.selfBias !== null && <> Self-bias: {pct(b.selfBias)} of #1 picks were in the voter's own {midWord("top5")}.</>}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h4 className="mb-1 text-sm font-semibold">Demand</h4>
                <DemandTable rows={b.rows} caption="Strengths the work calls on, by weighted points" />
              </div>
              <div className="space-y-3">
                <div>
                  <h4 className="mb-1 text-sm font-semibold">By domain</h4>
                  <ul className="grid grid-cols-2 gap-1 text-sm">
                    {DOMAINS.map((d) => (
                      <li key={d}>
                        {d}: <span className="font-mono">{b.split[d]}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="mb-1 text-sm font-semibold">{labelWord("underPressure")} ({midWord("raid")} counteractions)</h4>
                  <DemandTable rows={b.underPressure} caption={`What the ${midWord("party")} reaches for when the situation pushes back`} limit={6} />
                </div>
                {b.trends.length > 0 && (
                  <div>
                    <h4 className="mb-1 text-sm font-semibold">Reruns</h4>
                    <ul className="space-y-1 text-sm">
                      {b.trends.map((t) => (
                        <li key={t.roomKey}>
                          <span className="font-medium">{t.title}: </span>
                          {t.runs.map((r) => `${r.date}: ${r.top.join(", ")}`).join(" → ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
        <SharedBestiary category={category} role={role} />
      </div>
    </Disclosure>
  );
}
