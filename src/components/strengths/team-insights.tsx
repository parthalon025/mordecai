import { useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Compass, EyeOff, Flame, Layers, Repeat, ShieldCheck } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { DomainDot } from "@/components/strengths/primitives";
import { useScopeStage } from "@/hooks/use-guilds";
import { DOMAIN_GAP_MOVE, PRESSURE_SIGNS, STAGES, STAGE_FOCUS, TEAMING, type TeamStage } from "@/lib/coaching";
import { DOMAIN_STYLE, firstName, personHref, type Person } from "@/lib/roster";
import { TOP_TEN, partyInsights, type InsightsReady } from "@/lib/party-overview";
import { cn } from "@/lib/utils";
import { fill } from "@/lib/skin";

const NO_STAGE = "__none";

function Block({ icon: Icon, title, children }: { icon: typeof Compass; title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden="true" className="size-4 text-primary" />
        {title}
      </h3>
      {children}
    </div>
  );
}

function TeamStagePanel({ people }: { people: Person[] }) {
  const scopeStage = useScopeStage();
  const stage = STAGES.find((s) => s.id === scopeStage.stage);
  const leanOn = useMemo(() => {
    if (!stage) return [];
    return people
      .map((p) => ({ p, themes: p.themes.filter((t) => t.rank <= TOP_TEN && stage.lean.includes(t.theme)).map((t) => t.theme) }))
      .filter((x) => x.themes.length > 0);
  }, [people, stage]);

  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold" id="stage-label">
          <Compass aria-hidden="true" className="size-4 text-primary" />
          {scopeStage.label}
        </span>
        {!scopeStage.loaded ? (
          <Skeleton className="h-8 w-44" />
        ) : (
          <Select
            value={scopeStage.stage || NO_STAGE}
            disabled={scopeStage.saving}
            onValueChange={(v) =>
              scopeStage.save(v === NO_STAGE ? "" : (v as TeamStage), () =>
                toast.error("Couldn't save the stage to OneDrive. Try again."),
              )
            }
          >
            <SelectTrigger aria-labelledby="stage-label" size="sm" className="w-44" data-pdf-exclude>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_STAGE}>Choose a stage</SelectItem>
              {STAGES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {stage && <p className="min-w-0 flex-1 text-sm">{stage.leader}</p>}
      </div>
      {stage && (
        <div className="mt-3 text-sm">
          <span className="text-xs text-muted-foreground">Lean on: </span>
          {leanOn.length === 0 ? (
            <span>No one has this stage's helpful themes ({stage.lean.join(", ")}) in their top 10, so plan for it deliberately.</span>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-2">
              {leanOn.map(({ p, themes }) => (
                <li key={p.name}>
                  <Link
                    to={personHref(p.name)}
                    className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="font-medium">{firstName(p.name)}</span>
                    <span className="text-xs text-muted-foreground">{themes.join(", ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function TeamInsights({ people }: { people: Person[] }) {
  const { stage } = useScopeStage();
  const data = useMemo(() => partyInsights(people, stage as TeamStage | ""), [people, stage]);

  return (
    <section aria-labelledby="insights-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude={data.state === "waiting" || undefined}>
      <h2 id="insights-heading" className="mb-3 text-base font-semibold">
        {fill("{Party} insights")}
      </h2>
      <TeamStagePanel people={people} />
      {data.state === "waiting" ? (
        <p className="mt-4 text-sm">{data.sentence}</p>
      ) : (
        <>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <Block icon={EyeOff} title="Blind spots">
              {data.gaps.length > 0 && (
                <ul className="mb-3 space-y-2 text-sm">
                  {data.gaps.map((d) => (
                    <li key={d} className="flex gap-2">
                      <DomainDot domain={d} className="mt-1.5" />
                      <span>{DOMAIN_GAP_MOVE[d]}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mb-1 text-xs text-muted-foreground">Themes no one has in their top 10</p>
              {data.missing.length === 0 ? (
                <p className="text-sm">Every theme appears in someone's top 10.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {data.missing.map(({ d, themes }) => (
                    <li key={d}>
                      <span className={cn("font-medium", DOMAIN_STYLE[d].text)}>{DOMAIN_STYLE[d].short}: </span>
                      {themes.join(", ")}
                    </li>
                  ))}
                </ul>
              )}
            </Block>

            <Block icon={Layers} title="Overused strengths">
              {data.overlaps.length === 0 ? (
                <p className="text-sm">{fill("No theme is shared by half the {party} or more; there's good variety.")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {data.overlaps.map((o) => (
                    <li key={o.theme}>
                      <span className="font-semibold">{o.theme}</span>{" "}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {o.c} of {data.n}
                      </span>
                      <span className="block">{o.risk}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Block>

            <Block icon={ShieldCheck} title="Psychological safety">
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                {data.safety.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </Block>

            <Block icon={Flame} title="Under pressure">
              {data.pressured.length === 0 ? (
                <p className="text-sm">{fill("No single domain dominates; watch each person's own signs in their {duel prep:plain}.")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {data.pressured.map((d) => (
                    <li key={d} className="flex gap-2">
                      <DomainDot domain={d} className="mt-1.5" />
                      <span>
                        <span className="font-medium">{d}: </span>
                        {PRESSURE_SIGNS[d]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Block>
          </div>
          <Teaming insights={data} stage={stage as TeamStage | ""} />
        </>
      )}
    </section>
  );
}

/** Align · Act · Adapt, from the party's mix, stage and size. */
function Teaming({ insights, stage }: { insights: InsightsReady; stage: TeamStage | "" }) {
  const { teaming: prompts, roles, n } = insights;
  const focus = stage ? STAGE_FOCUS[stage] : undefined;
  const stageLabel = STAGES.find((s) => s.id === stage)?.label.toLowerCase();
  return (
    <div className="mt-5 border-t pt-4">
      <Block icon={Repeat} title={fill("{Coop} · Align · Act · Adapt")}>
        <p className="mb-2 text-xs text-muted-foreground">{fill("How the {party} works together, from its strengths mix and stage.")}</p>
        <ol className="grid gap-3 md:grid-cols-3">
          {TEAMING.map((t) => (
            <li key={t.id} className={cn("rounded-lg border p-3", focus === t.id && "border-primary/60 bg-primary/5")}>
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {t.game} <span className="font-normal text-muted-foreground">({t.label})</span>
                {focus === t.id && stageLabel && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Focus at the {stageLabel} stage</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">{t.what}</p>
              <p className="mt-1.5 text-sm">{prompts[t.id]}</p>
              {roles[t.id] && n > 1 && (
                <p className="mt-1.5 text-xs">
                  <span className="font-semibold">Ask </span>
                  <Link to={personHref(roles[t.id]!.person.name)} className="font-semibold text-primary hover:underline">
                    {firstName(roles[t.id]!.person.name)}
                  </Link>{" "}
                  to lead it: {roles[t.id]!.practice.charAt(0).toLowerCase() + roles[t.id]!.practice.slice(1)} ({roles[t.id]!.themes.join(", ")}).
                </p>
              )}
            </li>
          ))}
        </ol>
      </Block>
    </div>
  );
}
