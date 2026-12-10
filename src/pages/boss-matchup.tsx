import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Crown, Eye, Swords, TriangleAlert, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { usePresenting } from "@/lib/presenting";
import { HiddenPlaceholder } from "@/components/strengths/private";
import { ThemeChip } from "@/components/boss/parts";
import { useBossChanges, useBossSessions, useBossSettings, useGroupContext } from "@/hooks/use-boss";
import { loadRisk, matchup, type Candidate } from "@/lib/boss-engine";
import { revealFor } from "@/lib/boss-session";
import { newId } from "@/lib/boss-store";
import { formatDate } from "@/lib/development";
import { localToday } from "@/lib/day";
import { personHref, firstName } from "@/lib/roster";
import { notesFor } from "@/lib/manager-notes";
import { PATH_REFRESH_DAYS } from "@/lib/paths";
import { useNotes } from "@/hooks/use-team-data";
import { useAppStore } from "@/lib/store";
import { CATEGORY_LABEL } from "@/lib/boss-content";
import { groupName } from "@/lib/boss-session-view";
import { glossed, labelWord, midWord } from "@/lib/skin";
import { notForReview } from "@/components/boss/hub";
import type { Decision, Outcome, Session } from "@/lib/boss-types";
import { achieve } from "@/lib/fun";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { GROWTH_RANGE } from "@/lib/ranks";
import { legacyPlan, pressedBy } from "@/lib/raid-tree";

function CandidateCard({ c, action, chosen }: { c: Candidate; action?: React.ReactNode; chosen?: boolean }) {
  return (
    <li className={cn("space-y-1 rounded-lg border p-3 text-sm", chosen && "border-primary bg-primary/10")}>
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        <Link to={personHref(c.name)} className="hover:underline">
          {c.name}
        </Link>
        {c.partial && <span className="rounded bg-muted px-1 text-xs font-normal">partial data ({labelWord("top5")} report)</span>}
        {chosen && <span className="rounded bg-primary/30 px-1 text-xs font-normal">chosen</span>}
      </p>
      <ul className="list-disc pl-5">
        {c.evidence.map((e, i) => (
          <li key={i}>{e.text}</li>
        ))}
      </ul>
      {action}
    </li>
  );
}

function OutcomeLog({ s, onSave }: { s: Session; onSave: (s: Session) => void }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!s.decisions.length) return null;
  const log = (d: Decision, result: Outcome["result"]) => {
    const o: Outcome = { id: `${s.id}:${newId("o")}`, name: d.name, role: d.role, result, date: localToday(), note: notes[d.name + d.role]?.slice(0, 300) };
    const next = { ...s, outcomes: [...s.outcomes, o] };
    onSave(next);
  };
  return (
    <section aria-labelledby="outcomes" className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <h2 id="outcomes" className="font-semibold">
        Outcome log
      </h2>
      <p className="text-xs text-muted-foreground">Once the work is done, log how it went. Over time you'll see how often your {midWord("matchup", true)} work.</p>
      <ul className="space-y-2">
        {s.decisions.map((d) => {
          const done = s.outcomes.filter((o) => o.name === d.name && o.role === d.role);
          return (
            <li key={d.name + d.role} className="space-y-1">
              <p>
                <span className="font-medium">{d.name}</span> · {d.role === "lead" ? labelWord("lead") : d.role === "support" ? labelWord("support") : `${labelWord("stretch")} with ${d.guide} mentoring`} · decided {formatDate(d.date, "MMM d")}
              </p>
              {done.map((o) => (
                <p key={o.id} className="text-xs text-muted-foreground">
                  Logged {formatDate(o.date, "MMM d")}: {o.result === "well" ? "went well" : o.result}
                  {o.note ? ` · ${o.note}` : ""}
                </p>
              ))}
              {done.length > 0 && done[done.length - 1].result !== "well" && (
                <p role="status" className="text-xs text-amber-300">
                  {done[done.length - 1].result === "poor"
                    ? `Check ${firstName(d.name)}'s readiness and coach before the next stretch. `
                    : `Mixed: in your next ${glossed("duel", midWord("duel"), "1:1")}, ask ${firstName(d.name)} what they'd change next time. `}
                  <Link to={`${personHref(d.name)}#crawler-lead`} className="underline underline-offset-2">
                    Open {firstName(d.name)}'s sheet
                  </Link>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Input aria-label={`Note on how it went for ${d.name}`} placeholder="Optional note" className="h-8 max-w-xs" value={notes[d.name + d.role] ?? ""} onChange={(e) => setNotes({ ...notes, [d.name + d.role]: e.target.value })} />
                <Button size="sm" variant="outline" onClick={() => log(d, "well")}>
                  Went well
                </Button>
                <Button size="sm" variant="outline" onClick={() => log(d, "mixed")}>
                  Mixed
                </Button>
                <Button size="sm" variant="outline" onClick={() => log(d, "poor")}>
                  Poor
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MatchupView({ s, all }: { s: Session; all: Session[] }) {
  const navigate = useNavigate();
  const group = useGroupContext(s.group.key, s.group.members);
  const { th } = useBossSettings();
  const changes = useBossChanges();
  const setQuestDraft = useAppStore((x) => x.setQuestDraft);
  const notes = useNotes();
  const [checks, setChecks] = useState<string[]>([]);
  const lead = s.decisions.find((d) => d.role === "lead")?.name;
  const rv = useMemo(() => revealFor(s, s.room.type === "raid" ? "action" : "main", { th }), [s, th]);
  const pressed = useMemo(() => {
    const m = s.moves.find((x) => x.type === "counter");
    if (s.tree) return pressedBy(s, m);
    const re = m?.reaction ? legacyPlan(s.room)?.reactions.find((r) => r.id === m.reaction) : undefined;
    return re ? re[m?.set ?? "likely"].presses : null;
  }, [s]);
  const people = group.people.filter((p) => s.group.members.includes(p.name));
  const mu = useMemo(
    () =>
      matchup({
        session: s,
        reveal: rv,
        people,
        nameOf: group.nameOf,
        outcomes: all.flatMap((x) => x.outcomes),
        categoryOf: (id) => all.find((x) => x.id === id)?.room.category,
        lead,
        pressed,
        th,
        pathOf: (n) => {
          const p = notesFor(notes.data, n).path;
          return p ? { id: p.id, date: p.date } : null;
        },
        readinessOf: (n) => notesFor(notes.data, n).readiness?.level ?? "",
        pathRefreshDays: PATH_REFRESH_DAYS,
        today: localToday(),
      }),
    [s, rv, people, group.nameOf, all, lead, pressed, th, notes.data],
  );
  const risk = loadRisk(all, th);
  const decide = (d: Omit<Decision, "date">) => {
    const decisions = [...s.decisions.filter((x) => !(x.name === d.name && x.role === d.role) && !(d.role === "lead" && x.role === "lead")), { ...d, date: localToday() }];
    changes.session.mutate({ ...s, decisions });
  };
  const undo = (d: Decision) => changes.session.mutate({ ...s, decisions: s.decisions.filter((x) => x !== d) });
  const isChosen = (name: string, role: Decision["role"]) => s.decisions.some((d) => d.name === name && d.role === role);
  // Called Shot: five accepted Matchups logged as went well.
  const wentWell = all.flatMap((x) => x.outcomes).filter((o) => o.result === "well" && o.role !== "stretch").length;
  useEffect(() => {
    if (wentWell >= 5) achieve("called-shot");
  }, [wentWell]);

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-start justify-between gap-3", STICKY_TITLE)}>
        <div>
          <p className="font-mono text-xs tracking-[0.2em] text-primary uppercase">{labelWord("matchup")} · private to you</p>
          <h1 className="text-xl font-black">{s.room.title}</h1>
          <p className="text-sm text-muted-foreground">
            {CATEGORY_LABEL[s.room.category]} · {formatDate(s.date, "MMM d")} · {groupName(s.group)}
          </p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={`/boss/${s.id}`}>
            <ArrowLeft aria-hidden="true" className="size-4" /> Back to the session
          </Link>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Evidence to help you choose, never a score. Strengths describe how people tend to work; anyone not listed may find this work less natural, which isn't a limit. {notForReview()}
      </p>
      <section className="rounded-xl border bg-card p-4 text-sm">
        <p>
          <span className="font-medium">The room called on: </span>
          {mu.topThemes.map((t, i) => (
            <span key={t}>
              {i ? ", " : ""}
              <ThemeChip theme={t} />
            </span>
          ))}
        </p>
        {mu.watchOut && (
          <p className="mt-1">
            <Eye aria-hidden="true" className="mr-1 inline size-4" />
            <span className="font-medium">Watch-out: </span>
            {mu.watchOut}
            {pressed ? `, which the ${midWord("raid")}'s reaction pressed.` : ", which the room weighted least. Plan for who covers it."}
          </p>
        )}
      </section>
      {!mu.allowed ? (
        <p role="status" className="rounded-xl border border-amber-500/50 p-4 text-sm text-amber-300">
          {mu.blockedBecause}
        </p>
      ) : (
        <>
          <section aria-labelledby="mu-lead" className="space-y-2">
            <h2 id="mu-lead" className="flex items-center gap-2 font-semibold">
              <Crown aria-hidden="true" className="size-4 text-primary" /> {labelWord("lead")} candidates
            </h2>
            {mu.lead.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {mu.lead.map((c) => (
                  <CandidateCard
                    key={c.name}
                    c={c}
                    chosen={lead === c.name}
                    action={
                      lead === c.name ? (
                        <Button size="sm" variant="ghost" onClick={() => undo(s.decisions.find((d) => d.role === "lead")!)}>
                          Undo
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => decide({ name: c.name, role: "lead" })}>
                          Choose as {labelWord("lead")}
                        </Button>
                      )
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No {midWord("crawler")} in this group has the room's top strengths in their {midWord("top5")} or growth zone. Consider a mentor from outside the group.</p>
            )}
          </section>
          {lead && (
            <section aria-labelledby="mu-support" className="space-y-2">
              <h2 id="mu-support" className="flex items-center gap-2 font-semibold">
                <UserPlus aria-hidden="true" className="size-4 text-primary" /> Support for {lead}
              </h2>
              {mu.support.length ? (
                <ul className="grid gap-3 md:grid-cols-2">
                  {mu.support.map((c) => (
                    <CandidateCard
                      key={c.name}
                      c={c}
                      chosen={isChosen(c.name, "support")}
                      action={
                        !isChosen(c.name, "support") && (
                          <Button size="sm" variant="outline" onClick={() => decide({ name: c.name, role: "support" })}>
                            Add as Support
                          </Button>
                        )
                      }
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{lead}'s {midWord("top5")} already covers the room's top domains.</p>
              )}
            </section>
          )}
          <section aria-labelledby="mu-stretch" className="space-y-2">
            <h2 id="mu-stretch" className="flex items-center gap-2 font-semibold">
              <Swords aria-hidden="true" className="size-4 text-primary" /> {labelWord("stretch")} (always with a mentor)
            </h2>
            {mu.stretch.length ? (
              <ul className="space-y-2 text-sm">
                {mu.stretch.map((st) => (
                  <li key={st.name + st.theme} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                    <span>
                      <span className="font-medium">{st.name}</span>: {st.theme} is #{st.rank} for them and they want to lead this. Mentor: {st.guide}.{st.partial ? " (partial data)" : ""}
                      {st.pathNote && <span className="block text-xs text-emerald-300">{st.pathNote}</span>}
                      {st.mentorPathNote && (
                        <span className="block text-xs text-emerald-300">
                          {st.guide}: {st.mentorPathNote}
                        </span>
                      )}
                      {st.readinessNote && (
                        <span className="block text-xs text-amber-300">
                          {st.readinessNote}{" "}
                          <Link to={`${personHref(st.name)}#crawler-lead`} className="underline underline-offset-2">
                            Open readiness
                          </Link>
                        </span>
                      )}
                    </span>
                    {!isChosen(st.name, "stretch") && (
                      <Button size="sm" variant="outline" onClick={() => decide({ name: st.name, role: "stretch", guide: st.guide })}>
                        Choose as {labelWord("stretch")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setQuestDraft({ person: st.name, goal: `${labelWord("stretch")}: help lead "${s.room.title}"-type work with ${st.guide} as mentor`, approach: `Use ${st.theme} on the next piece of ${CATEGORY_LABEL[s.room.category].toLowerCase()} work. ${st.guide} mentors; agree what you'll lead and when you'll check in.`, leadTheme: st.theme });
                        navigate(`${personHref(st.name)}#crawler-grow`);
                      }}
                    >
                      Start the {midWord("quest")}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No stretch picks: nobody with a top room strength in ranks {GROWTH_RANGE} also rated "want to lead" 4 or 5{s.settings.wantToLead ? "" : " (the question was off)"}.</p>
            )}
          </section>
        </>
      )}
      <section aria-labelledby="mu-check" className="rounded-xl border bg-card p-4 text-sm">
        <h2 id="mu-check" className="flex items-center gap-2 font-semibold">
          <ClipboardCheck aria-hidden="true" className="size-4" /> Before you decide
        </h2>
        <p className="text-xs text-muted-foreground">Strengths are one input among several.</p>
        <ul className="mt-2 space-y-1">
          {mu.checklist.map((c) => (
            <li key={c}>
              <label className="flex items-center gap-2">
                <Checkbox checked={checks.includes(c)} onCheckedChange={(v) => setChecks(v === true ? [...checks, c] : checks.filter((x) => x !== c))} />
                {c}
              </label>
            </li>
          ))}
        </ul>
      </section>
      {risk.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-xl border border-amber-500/50 p-3 text-sm text-amber-300">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {labelWord("loadRisk")}: {risk.map((r) => `${r.name} (${r.categories.length} categories)`).join(", ")} lead or support across many kinds of work.
        </p>
      )}
      <OutcomeLog s={s} onSave={(n) => changes.session.mutate(n)} />
    </div>
  );
}

export function BossMatchupPage() {
  const { id } = useParams();
  const sessions = useBossSessions();
  const presenting = usePresenting((x) => x.on);
  const s = (sessions.data ?? []).find((x) => x.id === id);
  if (presenting)
    return (
      <div className="space-y-3 p-6">
        <h1 className="text-xl font-bold">{labelWord("matchup")}</h1>
        <HiddenPlaceholder label={labelWord("matchup")} />
        <p className="text-sm text-muted-foreground">{labelWord("matchup")} never opens while presenting. Stop sharing your screen, then turn off Presenting in the top bar.</p>
      </div>
    );
  if (sessions.isPending) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!s || (!s.revealedAt && s.status !== "closed"))
    return (
      <div className="space-y-2 p-6">
        <h1 className="text-xl font-bold">{labelWord("matchup")} isn't ready</h1>
        <p className="text-sm text-muted-foreground">{labelWord("matchup")} opens after the {midWord("reveal")}.</p>
        <Button asChild variant="outline">
          <Link to="/encounters?tab=boss">Back to {midWord("bossRoom", true)}</Link>
        </Button>
      </div>
    );
  return <MatchupView s={s} all={sessions.data ?? []} />;
}
