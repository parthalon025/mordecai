import { useMemo, useRef } from "react";
import { BossDuelQuestions } from "@/components/boss/record";
import { HiddenPlaceholder, usePresentingOn } from "@/components/strengths/private";
import { FileUp, Lightbulb, Lock, UserRound } from "lucide-react";
import { PdfExportButton } from "@/components/pdf-export-button";
import { ExportWhenSettled } from "@/components/export-when-settled";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DomainDot } from "@/components/strengths/primitives";
import { AddProfileButton } from "@/components/strengths/profile-dialog";
import { EmailButton } from "@/components/strengths/share-actions";
import { useCrawlerPerson, useMe, useMyProfile } from "@/hooks/use-directory";
import { useNotes } from "@/hooks/use-team-data";
import { notesFor, openFollowUps } from "@/lib/manager-notes";
import { READINESS, expectationsFrame, leadColumns, mccForPerson } from "@/lib/leadership";
import { RAPPORT_LABEL, flexFor } from "@/lib/flex";
import { cadencePhrase } from "@/lib/duels";
import { useDuels } from "@/hooks/use-duels";
import { lastTalked, recurringTopics, strainCues } from "@/lib/note-signals";
import { synergies } from "@/lib/synergy";
import { pathById, pathName } from "@/lib/paths";
import { recognitionStyle } from "@/lib/playbook";
import { DOMAIN_NEEDS, OPEN_QUESTIONS, PRESSURE_SIGNS, REFLECTION_QUESTIONS, STYLE_HOW, THEME_COACHING, suggestStyle, type Style } from "@/lib/coaching";
import { STATUS_LABEL, formatDate, isOverdue, type DevelopmentPlan, checkInPhrase } from "@/lib/development";
import { localToday } from "@/lib/day";
import { prepEmailHtml, type PrepSection } from "@/lib/email";
import type { PersonInsights } from "@/lib/insights-store";
import { firstSentence } from "@/lib/report-sections";
import { DOMAINS, DOMAIN_STYLE, domainCounts, entraOf, firstName, type Person, type Roster } from "@/lib/roster";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { cn } from "@/lib/utils";
import { Disclosure } from "@/components/strengths/disclosure";
import { isNatural } from "@/lib/ranks";
import { fill } from "@/lib/skin";

/* ---------- Their report (personal text from an All 34 import) ---------- */

/** "Import report": a linked Crawler is already picked; one not linked yet opens with their name searched in Entra ID, so picking them links them. */
function ImportReportButton({ person }: { person: Person }) {
  const dir = useCrawlerPerson(person);
  return entraOf(person) && dir ? (
    <AddProfileButton startPick={dir} label="Import report" size="sm" />
  ) : (
    <AddProfileButton startSearch={person.name} label="Import report" size="sm" />
  );
}

export function ReportInsights({ person, insights }: { person: Person; insights: PersonInsights | undefined }) {
  const first = firstName(person.name);
  const themes = person.themes.filter((t) => insights?.themes[t.theme]).slice(0, 10);
  return (
    <section aria-labelledby="report-heading" className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 id="report-heading" className="text-base font-semibold">
          In {first}'s words <span className="font-normal text-muted-foreground">· from their report</span>
        </h2>
        {insights && (
          <span className="text-xs text-muted-foreground">Imported {formatDate(insights.importedOn, "MMM d, yyyy")}</span>
        )}
      </div>
      {themes.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 p-4" data-pdf-exclude>
          <FileUp aria-hidden="true" className="size-5 text-muted-foreground" />
          <p className="min-w-0 flex-1 text-sm">
            Import {first}'s All 34 report to see what Gallup wrote about each of their top themes, personalized to them.
          </p>
          <ImportReportButton person={person} />
        </div>
      ) : (
        <Accordion type="multiple" className="px-4">
          {themes.map((t) => {
            const s = insights!.themes[t.theme]!;
            return (
              <AccordionItem key={t.theme} value={t.theme}>
                <AccordionTrigger className="py-3 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="w-6 text-right text-sm font-black tabular-nums">{t.rank}</span>
                    <DomainDot domain={t.domain} />
                    <span className="font-semibold">{t.theme}</span>
                    {s.succeed && <span className="hidden min-w-0 truncate text-sm font-normal text-muted-foreground md:inline">{firstSentence(s.succeed)}</span>}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="space-y-3 pb-4 pl-9 text-sm">
                  {s.unique && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Why it's unique to {first}</h3>
                      <p className="leading-relaxed">{s.unique}</p>
                    </div>
                  )}
                  {s.succeed && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">How they succeed with it</h3>
                      <p>{s.succeed}</p>
                    </div>
                  )}
                  {s.thrive && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">How they can thrive</h3>
                      <p>{s.thrive}</p>
                    </div>
                  )}
                  {s.actions.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Actions to try</h3>
                      <ul className="list-disc space-y-1 pl-5">
                        {s.actions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {s.blindSpots.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Blind spots</h3>
                      <ul className="list-disc space-y-1 pl-5">
                        {s.blindSpots.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
    </section>
  );
}

/* ---------- You and them ---------- */

export function ManagerLens({ person, roster }: { person: Person; roster: Roster }) {
  const me = useMe();
  const mine = useMyProfile(roster);
  const notes = useNotes();
  const first = firstName(person.name);
  const readiness = notesFor(notes.data, person.name).readiness?.level ?? null;

  const view = useMemo(() => {
    if (!mine || mine.name === person.name) return null;
    const myDomains = domainCounts(mine.themes, 10);
    const theirDomains = domainCounts(person.themes, 10);
    const theyBring = DOMAINS.filter((d) => theirDomains[d] - myDomains[d] >= 2);
    const youBring = DOMAINS.filter((d) => myDomains[d] - theirDomains[d] >= 2);
    return { flex: flexFor(mine, person, readiness), theyBring, youBring };
  }, [mine, person, readiness]);

  return (
    <Disclosure
      id="lens"
      icon={<UserRound aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          You and {first} <span className="font-normal text-muted-foreground">· flex</span>
        </>
      }
      actions={
        view && (
          <span className="rounded-full border border-primary/40 px-2.5 py-0.5 text-xs" title={RAPPORT_LABEL[view.flex.rapport].hint}>
            {RAPPORT_LABEL[view.flex.rapport].game} ({RAPPORT_LABEL[view.flex.rapport].label})
          </span>
        )
      }
      summary={view ? view.flex.lens : mine ? undefined : `Add your own profile to see how to flex for ${first}.`}
    >
      <div className="mt-3" />
      {!me.data ? (
        <p className="text-sm">Signing you in…</p>
      ) : !mine ? (
        <div className="space-y-3 text-sm" data-pdf-exclude>
          <p>Add your own CliftonStrengths profile to see how to flex for {first}.</p>
          <AddProfileButton startPick={me.data} label="Add my profile" size="sm" />
        </div>
      ) : mine.name === person.name ? (
        <p className="text-sm">{fill("This is your profile. Open {crawler:a} to see how you work together.")}</p>
      ) : (
        view && (
          <div className="space-y-3 text-sm">
            <p className="font-medium">{view.flex.lens}</p>
            {view.flex.pulls.length > 0 && (
              <ul className="space-y-2" aria-label="Where your styles pull apart">
                {view.flex.pulls.map((x) => (
                  <li key={`${x.mine}-${x.theirs}`} className="rounded-lg border p-2">
                    <p className="font-semibold">
                      Your {x.mine} and their {x.theirs}
                    </p>
                    <p>{x.where}</p>
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">{fill("{Flex}")}: </span>
                      {x.flex}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid gap-2">
              <div>
                <dt className="text-xs text-muted-foreground">Talk with them</dt>
                <dd>{view.flex.speak}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Hand them work</dt>
                <dd>{view.flex.delegate}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Recognize them</dt>
                <dd>{view.flex.recognize}</dd>
              </div>
              {view.flex.principles && (
                <div>
                  <dt className="text-xs text-muted-foreground">Leadership principles</dt>
                  <dd>{view.flex.principles}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted-foreground">Common ground (both top 10)</dt>
                <dd>{view.flex.common.length ? view.flex.common.join(", ") : "None. Expect different instincts; that's useful."}</dd>
              </div>
              {view.theyBring.length > 0 && (
                <div>
                  <dt className="text-xs text-muted-foreground">{first} brings more</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1">
                    {view.theyBring.map((d) => (
                      <span key={d} className={cn("inline-flex items-center gap-1.5", DOMAIN_STYLE[d].text)}>
                        <DomainDot domain={d} className="size-2" />
                        {d}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              {view.youBring.length > 0 && (
                <div>
                  <dt className="text-xs text-muted-foreground">You bring more</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1">
                    {view.youBring.map((d) => (
                      <span key={d} className={cn("inline-flex items-center gap-1.5", DOMAIN_STYLE[d].text)}>
                        <DomainDot domain={d} className="size-2" />
                        {d}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
            {view.flex.partial && <p className="text-xs text-muted-foreground">Based on the themes on file; there may be more pulls in themes not yet shared.</p>}
          </div>
        )
      )}
    </Disclosure>
  );
}

/* ---------- 1:1 prep ---------- */

const lowerFirst = (t: string) => (t && /^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

function buildPrep(
  person: Person,
  plan: DevelopmentPlan | undefined,
  roster: Roster,
  insights: PersonInsights | undefined,
  readiness?: { style: Style; label: string },
  extra?: { flex?: string; synergy?: { pair: string; watch: string } },
): PrepSection[] {
  const top = person.themes.filter((t) => isNatural(t.rank));
  const dominant = person.dominantDomains[0] ?? top[0]?.domain ?? "Strategic Thinking";
  const overdue = plan ? isOverdue(plan) : false;
  // The readiness you set for their goal wins over the guess from quest status.
  const { style, why } = readiness ? { style: readiness.style, why: `You marked them "${readiness.label.toLowerCase()}".` } : suggestStyle(plan, overdue);

  const focus: PrepSection["lines"] = [{ label: `Style: ${style}`, text: `${why} ${STYLE_HOW[style]}` }];
  if (plan?.goal) {
    focus.push({ label: fill("{Quest}"), text: `${plan.goal} (${STATUS_LABEL[plan.status]}${plan.checkIn ? `, check-in ${formatDate(plan.checkIn, "MMM d")}` : ""}${overdue ? ", overdue" : ""})` });
    if (plan.keyResult) focus.push({ label: "Key result", text: plan.keyResult });
  } else {
    focus.push({ label: fill("{Quest}"), text: "None yet. Agree one goal they'll lead with a top theme." });
  }
  const alliances = roster.pairingHistory.filter((h) => h.status === "active" && h.names.includes(person.name));
  if (alliances.length) {
    focus.push({ label: fill("{Alliance:many}"), text: alliances.map((a) => a.names.filter((n) => n !== person.name).join(", ")).join("; ") });
  }
  if (extra?.flex) focus.push({ label: fill("{Flex}"), text: extra.flex });

  const motivate: PrepSection["lines"] = DOMAIN_NEEDS[dominant].map((n) => ({ label: n.need, text: n.move }));
  const recognize: PrepSection["lines"] = top.slice(0, 3).map((t) => ({ label: t.theme, text: THEME_COACHING[t.theme]?.recognize ?? "" }));

  const ask: PrepSection["lines"] = top.slice(0, 2).map((t) => ({ label: t.theme, text: THEME_GUIDE[t.theme]?.ask ?? "" }));
  ask.push({ text: OPEN_QUESTIONS[0]! }, { text: OPEN_QUESTIONS[4]! });
  if (plan?.status === "in-progress") REFLECTION_QUESTIONS.forEach((q) => ask.push({ label: "Check-in", text: q }));

  const watch: PrepSection["lines"] = top.slice(0, 2).map((t) => {
    const fromReport = insights?.themes[t.theme]?.blindSpots[0];
    return { label: t.theme, text: fromReport ? firstSentence(fromReport) : (THEME_GUIDE[t.theme]?.watch ?? "") };
  });
  watch.push({ label: "Under pressure", text: PRESSURE_SIGNS[dominant] });
  if (extra?.synergy) watch.push({ label: extra.synergy.pair, text: extra.synergy.watch });
  if (top[0]) watch.push({ label: "Drains", text: THEME_COACHING[top[0].theme]?.drains ?? "" });

  const sections: PrepSection[] = [
    { title: "Focus", lines: focus },
    { title: "Motivate", lines: motivate },
    { title: "Recognize", lines: recognize },
    { title: "Ask", lines: ask },
    { title: "Watch for", lines: watch },
  ];
  const succeed = top
    .map((t) => ({ t: t.theme, s: insights?.themes[t.theme]?.succeed }))
    .filter((x): x is { t: string; s: string } => !!x.s)
    .slice(0, 3)
    .map((x) => ({ label: x.t, text: firstSentence(x.s) }));
  if (succeed.length) sections.splice(1, 0, { title: "At their best (their report)", lines: succeed });
  const thrive = person.themes
    .filter((t) => t.rank <= 10)
    .map((t) => ({ t: t.theme, s: insights?.themes[t.theme]?.thrive }))
    .filter((x): x is { t: string; s: string } => !!x.s)
    .slice(0, 2)
    .map((x) => ({ label: x.t, text: firstSentence(x.s) }));
  if (thrive.length) sections.splice(succeed.length ? 2 : 1, 0, { title: "Thrives when (their report)", lines: thrive });
  return sections;
}

function PrepFollowUps({ name }: { name: string }) {
  const presenting = usePresentingOn();
  const notes = useNotes();
  const duels = useDuels();
  const pn = notesFor(notes.data, name);
  const open = openFollowUps(pn);
  const last = pn.notes[0];
  const path = pathById(pn.path?.id);
  const talked = lastTalked(pn);
  const topics = recurringTopics(pn, name);
  const strain = strainCues(pn, localToday());
  const cal = duels.byName[name];
  if (!last && open.length === 0 && !path && !cal) return null;
  if (presenting) return <HiddenPlaceholder label="From your private notes" compact className="mx-4 my-3" />;
  return (
    <div className="border-t px-4 py-3" data-pdf-exclude>
      <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
        <Lock aria-hidden="true" className="size-3.5" />
        From your private notes
      </h3>
      <ul className="space-y-1 text-sm">
        {open.map((o) => (
          <li key={o.item.id}>
            <span className="font-semibold">Follow up: </span>
            {o.item.text}
          </li>
        ))}
        {last?.quest && (
          <li>
            <span className="font-semibold">{fill("{Quest} last time (")}{formatDate(last.date, "MMM d")}): </span>
            {last.quest}
          </li>
        )}
        {path && (
          <li>
            <span className="font-semibold">Their path: </span>
            {pathName(path)}. Ask what energized them and what drained them since you last talked.
          </li>
        )}
        {talked && (
          <li>
            <span className="font-semibold">Last time ({formatDate(talked.date, "MMM d")}): </span>
            {talked.text}
          </li>
        )}
        {topics.length > 0 && (
          <li>
            <span className="font-semibold">Comes up often: </span>
            {topics.map((t) => fill`${t.word} (${t.notes} {duel:many})`).join(", ")}. Ask what's changed.
          </li>
        )}
        {strain.length > 0 && (
          <li className="text-amber-700 dark:text-amber-300">
            <span className="font-semibold">Possible strain: </span>
            you wrote {strain.map((x) => `"${x.cue}" (${formatDate(x.date, "MMM d")})`).join(", ")}. Ask how they're doing, really.
          </li>
        )}
        {cal && (
          <li>
            <span className="font-semibold">From your calendar: </span>
            {cal.next ? fill`next {duel} ${formatDate(cal.next, "EEE, MMM d · h:mm a")}` : fill("no {duel} booked in the next two weeks")}
            {cal.count60 ? `; ${cal.count60} in the last 60 days${cadencePhrase(cal.cadenceDays) ? `, ${cadencePhrase(cal.cadenceDays)}` : ""}` : ""}.
          </li>
        )}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">Shown here only; not in the download or email.</p>
    </div>
  );
}

export function OneOnOnePrep({
  person,
  plan,
  roster,
  insights,
}: {
  person: Person;
  plan: DevelopmentPlan | undefined;
  roster: Roster;
  insights: PersonInsights | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const me = useMe();
  const notes = useNotes();
  const mine = useMyProfile(roster);
  const duels = useDuels();
  const nextDuel = duels.byName[person.name]?.next;
  const level = notesFor(notes.data, person.name).readiness?.level ?? "";
  const flex = mine && mine.name !== person.name ? flexFor(mine, person, level || null) : null;
  const syn = synergies(person, 1)[0];
  const rs = recognitionStyle(person);
  const mcc = mccForPerson(person, level, `${rs.label}. ${rs.how}`);
  const ready = READINESS.find((r) => r.id === level);
  const sections = buildPrep(person, plan, roster, insights, ready ? { style: ready.style, label: ready.label } : undefined, {
    flex: flex ? (flex.pulls[0] ? `Your ${flex.pulls[0].mine} and their ${flex.pulls[0].theirs}: ${flex.pulls[0].flex}` : flex.speak) : undefined,
    synergy: syn ? { pair: `${syn.a} + ${syn.b}`, watch: syn.watch } : undefined,
  });
  // One line per Manager expectation, labelled with the expectation it falls under (at Microsoft, Model · Coach · Care).
  const columns = leadColumns<{ text: string }>(mcc);
  const under = (line: { text: string }) => (expectationsFrame() ? columns.find((c) => c.lines.includes(line))?.label : undefined);
  const lead = [
    { line: mcc.model[0]!, text: mcc.model[0]!.text },
    { line: mcc.coach[0]!.label === "Set readiness" ? mcc.coach[1]! : mcc.coach[0]!, text: mcc.coach[0]!.label === "Set readiness" ? mcc.coach[1]!.text : `${mcc.coach[0]!.label}. ${mcc.coach[0]!.text}` },
    { line: mcc.care[2]!, text: `Help them recharge: ${lowerFirst(mcc.care[2]!.text)}` },
  ];
  sections.unshift({
    title: expectationsFrame() || "Lead them this week",
    lines: lead.map((l) => ({ ...(under(l.line) ? { label: under(l.line) } : {}), text: l.text })),
  });
  const when = nextDuel
    ? fill`Next {duel} ${formatDate(nextDuel, "EEE, MMM d · h:mm a")}`
    : plan?.checkIn && plan.status !== "done"
      ? `${checkInPhrase(plan)} ${formatDate(plan.checkIn, "EEE, MMM d")}`
      : `Prepared ${formatDate(localToday(), "EEE, MMM d")}`;
  const first = firstName(person.name);

  return (
    <section aria-labelledby="prep-heading" className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 id="prep-heading" className="flex items-center gap-2 text-base font-semibold">
          <Lightbulb aria-hidden="true" className="size-4 text-primary" />
          {fill("{Duel prep:plain}")}{" "}<span className="font-normal text-muted-foreground">· {when}</span>
        </h2>
        <div className="flex flex-wrap items-start gap-2" data-pdf-exclude>
          <ExportWhenSettled>
            <PdfExportButton targetRef={ref} fileName={fill`{Duel} prep (1-1) ${person.name}`}>
              Download prep
            </PdfExportButton>
          </ExportWhenSettled>
          {me.data?.mail && (
            <EmailButton
              label="Email to me"
              draft={{
                title: fill`Email yourself the {duel prep:plain} for ${first}`,
                description: "Goes to your own inbox",
                defaultTo: me.data.mail,
                defaultSubject: fill`{Duel prep:plain}: ${person.name}`,
                defaultNote: "",
                buildHtml: (note) => prepEmailHtml(person.name, when, sections, note),
              }}
            />
          )}
        </div>
      </div>
      <div ref={ref} className="grid gap-x-8 gap-y-5 bg-card p-4 md:grid-cols-2">
        <p className="sr-only">{fill("{Duel prep:plain} for")}{" "}{person.name}</p>
        {sections.map((s) => (
          <div key={s.title}>
            <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">{s.title}</h3>
            <ul className="space-y-1.5 text-sm">
              {s.lines.map((l, i) => (
                <li key={i}>
                  {l.label && <span className="font-semibold">{l.label}: </span>}
                  {l.text}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <PrepFollowUps name={person.name} />
      <BossDuelQuestions person={person} />
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Prompts describe how {first} tends to work, not performance.
      </p>
    </section>
  );
}
