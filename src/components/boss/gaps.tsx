import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Handshake, Swords, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Disclosure } from "@/components/strengths/disclosure";
import { Private } from "@/components/strengths/private";
import { ThemeChip, pct } from "@/components/boss/parts";
import { useGapData, wantFor } from "@/hooks/use-boss-insights";
import { useBossSessions, useGroupContext } from "@/hooks/use-boss";
import { useRoster, ROSTER_KEY } from "@/hooks/use-team-data";
import { useScope } from "@/hooks/use-guilds";
import { useAppStore } from "@/lib/store";
import { developmentPlan, loadRisk, ZONES, type GapPlan, type GapRow } from "@/lib/boss-engine";
import { recordPairing } from "@/lib/roster-write";
import { personHref, type Person } from "@/lib/roster";
import { todayIso } from "@/lib/development";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { GROWTH_RANGE, naturalLabel } from "@/lib/ranks";
import { GALLUP_REPORTS } from "@/lib/report-import";
import { fromSkin, glossed, labelWord, midWord } from "@/lib/skin";

const ZONE_NOTE: Record<GapRow["zone"], string> = fromSkin(() => ({
  "Critical gap": `The work calls on it often and few ${midWord("crawler", true)} have it in their ${midWord("top5")}.`,
  Covered: `Called on often, and several ${midWord("crawler", true)} bring it naturally.`,
  Untapped: `Plenty of ${midWord("crawler", true)} have it; the work rarely calls on it so far.`,
  "Low priority": "Rarely called on, and few have it.",
}));

function PlanCard({ g, people }: { g: GapPlan; people: Person[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const setQuestDraft = useAppStore((s) => s.setQuestDraft);
  const startQuest = (name: string, guide: string) => {
    setQuestDraft({ person: name, goal: `Grow ${g.theme} on real work${guide ? `, with ${guide} as mentor` : ""}`, approach: `Pick one live piece of work that calls on ${g.theme}. ${guide ? `Watch how ${guide} handles it, then lead the next one while they coach.` : "Narrate how you'd handle it, then lead the next one."}`, leadTheme: g.theme });
    navigate(`${personHref(name)}#crawler-grow`);
  };
  const ally = async (a: string, b: string) => {
    try {
      await recordPairing(a, b, todayIso());
      await qc.invalidateQueries({ queryKey: ROSTER_KEY });
      toast.success(`${labelWord("alliance")} formed: ${a} and ${b}.`);
    } catch {
      toast.error("Couldn't save to OneDrive. Try again.");
    }
  };
  const guide = g.mentors[0] ?? "";
  return (
    <li className="space-y-2 rounded-lg border p-3 text-sm">
      <p className="font-semibold">
        <ThemeChip theme={g.theme} /> <span className="font-normal text-muted-foreground">· critical gap</span>
      </p>
      <p>
        <span className="font-medium">Mentors ({naturalLabel()}): </span>
        {g.mentors.length ? g.mentors.join(", ") : `nobody in this group yet; look across the ${midWord("party")} or wider`}
      </p>
      <div>
        <p className="font-medium">Learners (ranks {GROWTH_RANGE})</p>
        {g.learners.length ? (
          <ul className="mt-1 space-y-1">
            {g.learners.slice(0, 5).map((l) => (
              <li key={l.name} className="flex flex-wrap items-center gap-2">
                <span>
                  {l.name} <span className="text-muted-foreground">(#{l.rank})</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => startQuest(l.name, guide)}>
                  <Swords aria-hidden="true" className="size-4" /> Start {midWord("quest")}
                </Button>
                {guide && guide !== l.name && people.some((p) => p.name === guide) && (
                  <Button size="sm" variant="ghost" onClick={() => void ally(guide, l.name)}>
                    <Handshake aria-hidden="true" className="size-4" /> {labelWord("alliance")} with {guide}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No one in the growth zone for this theme.</p>
        )}
      </div>
      {g.needFullReport.length > 0 && <p className="text-xs text-muted-foreground">All 34 report needed: {g.needFullReport.join(", ")}.</p>}
      <p>
        <span className="font-medium">{glossed("battle", labelWord("battle"), "meeting")} exercise: </span>
        {g.battle}
      </p>
    </li>
  );
}

export function GapPanel() {
  const [whole, setWhole] = useState(false);
  const { guild } = useScope();
  const data = useGapData(whole);
  const sessions = useBossSessions();
  const roster = useRoster();
  const group = useGroupContext();
  const plan = useMemo(() => (data ? developmentPlan(data.rows, data.people, wantFor(sessions.data ?? [], group.mailOf)) : []), [data, sessions.data, group.mailOf]);
  const risk = useMemo(() => loadRisk(sessions.data ?? []), [sessions.data]);
  const stretch = (sessions.data ?? []).flatMap((s) => s.decisions.filter((d) => d.role === "stretch" && d.guide).map((d) => ({ ...d, room: s.room.title })));
  const crit = data?.rows.filter((r) => r.zone === "Critical gap") ?? [];
  if (!data) return null;
  return (
    <Disclosure
      id="boss-gaps"
      title="Gap map and growth plan"
      headingLevel={3}
      summary={data.b.sessions ? (crit.length ? `Critical gaps: ${crit.map((r) => r.theme).join(", ")}` : "No critical gaps right now.") : "Needs at least one session."}
    >
      <div className="mt-3 space-y-4">
        {guild && (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={whole} onCheckedChange={setWhole} /> Compare against the whole {midWord("party")} instead of {guild.name}
          </label>
        )}
        <p className="text-xs text-muted-foreground">Supply counts {midWord("top5")} for everyone, so {GALLUP_REPORTS.top5} and {GALLUP_REPORTS.all34} reports compare fairly. Developed cover (completed {midWord("quest", true)} leading with the theme) shows beside supply and never changes a zone.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {ZONES.map((z) => {
            const rows = data.rows.filter((r) => r.zone === z && (r.points > 0 || r.highSupply));
            return (
              <section key={z} aria-labelledby={`zone-${z}`} className="rounded-lg border p-3">
                <h4 id={`zone-${z}`} className="text-sm font-semibold">
                  {z} ({rows.length})
                </h4>
                <p className="mb-2 text-xs text-muted-foreground">{ZONE_NOTE[z]}</p>
                <ul className="space-y-1 text-sm">
                  {rows.slice(0, 10).map((r) => (
                    <li key={r.theme}>
                      <ThemeChip theme={r.theme} className="font-medium" /> <span className="text-muted-foreground">· picked in {pct(r.pickRate)} · {labelWord("top5")}: {r.supply.length}{r.developed.length ? ` · developed: ${r.developed.length}` : ""}</span>
                    </li>
                  ))}
                  {!rows.length && <li className="text-muted-foreground">None.</li>}
                </ul>
              </section>
            );
          })}
        </div>
        <section aria-labelledby="gap-domains">
          <h4 id="gap-domains" className="mb-1 text-sm font-semibold">
            By domain
          </h4>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {data.domains.map((d) => (
              <li key={d.domain}>
                <span className="font-medium">{d.domain}</span>: {d.zone} · {d.share}% of demand · {d.supply.length} lead with it
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="gap-plan">
          <h4 id="gap-plan" className="mb-2 text-sm font-semibold">
            Growth plan
          </h4>
          {plan.length ? (
            <ul className="grid gap-3 lg:grid-cols-2">
              {plan.map((g) => (
                <PlanCard key={g.theme} g={g} people={roster.data?.people ?? []} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No critical gaps to plan for yet.</p>
          )}
          {stretch.length > 0 && (
            <Private label={`${labelWord("stretch")} picks`}>
              <p className="mt-3 text-sm font-medium">{labelWord("stretch")} picks from {midWord("matchup", true)}</p>
              <ul className="list-disc pl-5 text-sm">
                {stretch.map((s, i) => (
                  <li key={i}>
                    {s.name} on "{s.room}", mentored by {s.guide}
                  </li>
                ))}
              </ul>
            </Private>
          )}
        </section>
        {risk.length > 0 && (
          <Private label={labelWord("loadRisk")}>
            <p className="flex items-start gap-1.5 text-sm text-amber-300">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {labelWord("loadRisk")}: {risk.map((r) => `${r.name} leads or supports in ${r.categories.length} categories (${r.categories.map((c) => CATEGORY_LABEL[c]).join(", ")})`).join("; ")}. Spread the work so nobody becomes a single point of failure.
            </p>
          </Private>
        )}
      </div>
    </Disclosure>
  );
}
