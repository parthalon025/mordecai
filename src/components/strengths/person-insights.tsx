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
import { notesFor } from "@/lib/manager-notes";
import { RAPPORT_LABEL, flexFor } from "@/lib/flex";
import { useDuels } from "@/hooks/use-duels";
import { duelPrepView } from "@/lib/crawler-sheet";
import { formatDate, type DevelopmentPlan } from "@/lib/development";
import { localToday } from "@/lib/day";
import type { PersonInsights } from "@/lib/insights-store";
import { firstSentence } from "@/lib/report-sections";
import { DOMAINS, DOMAIN_STYLE, domainCounts, entraOf, firstName, type Person, type Roster } from "@/lib/roster";
import { cn } from "@/lib/utils";
import { Disclosure } from "@/components/strengths/disclosure";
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
                    {s.succeed && <span className="hidden min-w-0 wrap-anywhere text-sm font-normal text-muted-foreground md:inline">{firstSentence(s.succeed)}</span>}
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
  const presenting = usePresentingOn();
  const prep = duelPrepView({
    person,
    plan,
    roster,
    insights,
    notes: notesFor(notes.data, person.name),
    me: mine,
    calendar: duels.byName[person.name],
    today: localToday(),
  });
  const first = firstName(person.name);

  return (
    <section aria-labelledby="prep-heading" className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 id="prep-heading" className="flex items-center gap-2 text-base font-semibold">
          <Lightbulb aria-hidden="true" className="size-4 text-primary" />
          {fill("{Duel prep:plain}")}{" "}<span className="font-normal text-muted-foreground">· {prep.subtitle}</span>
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
                buildHtml: (note) => prep.emailHtml(note),
              }}
            />
          )}
        </div>
      </div>
      {prep.privateLines.length > 0 &&
        (presenting ? (
          <HiddenPlaceholder label="From your private notes" compact className="mx-4 my-3" />
        ) : (
          <div className="border-b px-4 py-3" data-pdf-exclude>
            <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              <Lock aria-hidden="true" className="size-3.5" />
              From your private notes
            </h3>
            <ul className="space-y-1 text-sm">
              {prep.privateLines.map((l, i) => (
                <li key={i} className={cn(l.strain && "text-amber-700 dark:text-amber-300")}>
                  {l.label && <span className="font-semibold">{l.label}: </span>}
                  {l.text}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted-foreground">Shown here only; not in the download or email.</p>
          </div>
        ))}
      <div ref={ref} className="grid gap-x-8 gap-y-5 bg-card p-4 md:grid-cols-2">
        <p className="sr-only">{fill("{Duel prep:plain} for")}{" "}{person.name}</p>
        {prep.sections.map((s) => (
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
      <BossDuelQuestions person={person} />
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Prompts describe how {first} tends to work, not performance.
      </p>
    </section>
  );
}
