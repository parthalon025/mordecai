import { useRef, useState } from "react";
import { ClassTag, NamesWithClass } from "@/components/strengths/easter-eggs";
import { Link } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DomainBadge, DomainDot } from "@/components/strengths/primitives";
import { ShareActions } from "@/components/strengths/share-actions";
import { WithRoster } from "@/components/strengths/with-roster";
import { useMe, useSignOff } from "@/hooks/use-directory";
import { usePlans } from "@/hooks/use-team-data";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { useScope, useScopeStage } from "@/hooks/use-guilds";
import { DOMAIN_GAP_MOVE, DOMAIN_NEEDS, STAGES, THEME_COACHING } from "@/lib/coaching";
import { formatDate } from "@/lib/development";
import { localToday } from "@/lib/day";
import { noteEmailHtml } from "@/lib/email";
import { recognitionStyle } from "@/lib/playbook";
import { PRINCIPLES, principleShares } from "@/lib/leadership";
import { naturalPractices, partyPractices, practiceWithThemes } from "@/lib/practices";
import { DOMAINS, domainCounts, type Domain, type Person, type Roster } from "@/lib/roster";
import { fittedPdfOptions } from "@/lib/pdf-fit";
import { isNatural } from "@/lib/ranks";
import { fill, labelWord, productName, word } from "@/lib/skin";

function PersonGuide({ person, quest }: { person: Person; quest: string }) {
  const domain = person.dominantDomains[0];
  const top5 = person.themes.filter((t) => isNatural(t.rank));
  const style = recognitionStyle(person);
  const drains = top5
    .map((t) => THEME_COACHING[t.theme]?.drains)
    .filter((d): d is string => !!d)
    .slice(0, 2);
  return (
    <article className="break-inside-avoid space-y-2 rounded-xl border p-4" aria-label={person.name}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold">
          <span>{person.name}</span>
          <ClassTag domain={person.dominantDomains[0]} />
        </h3>
        <div className="flex flex-wrap gap-1">
          {person.dominantDomains.map((d) => (
            <DomainBadge key={d} domain={d} />
          ))}
        </div>
      </div>
      <p className="text-sm">
        <span className="font-semibold">{labelWord("top5")}: </span>
        {top5.map((t) => t.theme).join(", ")}
      </p>
      <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
        {domain && (
          <>
            <dt className="font-semibold">Works best when</dt>
            <dd>{DOMAIN_NEEDS[domain][0]?.move}</dd>
          </>
        )}
        {naturalPractices(person, 2).length > 0 && (
          <>
            <dt className="font-semibold">Leads by</dt>
            <dd>{naturalPractices(person, 2).map((f) => practiceWithThemes(f)).join("; ")}</dd>
          </>
        )}
        <dt className="font-semibold">Recognize them</dt>
        <dd>
          {style.label}. {style.how}
        </dd>
        {drains.length > 0 && (
          <>
            <dt className="font-semibold">Drained by</dt>
            <dd>{drains.join(" ")}</dd>
          </>
        )}
        {quest && (
          <>
            <dt className="font-semibold">{fill("Current {quest}")}</dt>
            <dd>{quest}</dd>
          </>
        )}
      </dl>
    </article>
  );
}

function HandoffView({ roster }: { roster: Roster }) {
  const ref = useRef<HTMLDivElement>(null);
  const me = useMe();
  const signOff = useSignOff();
  const plans = usePlans();
  const { stage: stageId } = useScopeStage();
  const { guild } = useScope();
  const [withQuests, setWithQuests] = useState(true);

  const included = roster.people.filter((p) => !!p.consentDate);
  const excluded = roster.people.filter((p) => !p.consentDate);
  const stage = STAGES.find((s) => s.id === stageId);
  const counts = Object.fromEntries(
    DOMAINS.map((d) => [d, included.reduce((s, p) => s + domainCounts(p.themes, 5)[d], 0)]),
  ) as Record<Domain, number>;
  const lightest = included.length ? DOMAINS.reduce((m, d) => (counts[d] < counts[m] ? d : m), DOMAINS[0]!) : null;
  const includedNames = new Set(included.map((p) => p.name));
  const principles = included.length ? principleShares(included) : null;
  const uncovered = included.length ? partyPractices(included).filter((x) => x.carriers.length === 0) : [];
  const alliances = roster.pairingHistory.filter((h) => h.status === "active" && h.names.every((n) => includedNames.has(n)));
  const questFor = (name: string) => {
    if (!withQuests) return "";
    const plan = (plans.data ?? []).find((x) => x.person === name && x.status !== "done" && x.goal.trim());
    return plan ? `${plan.goal}${plan.leadTheme ? ` (using ${plan.leadTheme})` : ""}` : "";
  };

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link to="/tactics">
              <ArrowLeft aria-hidden="true" className="size-4" />
              Tactics
            </Link>
          </Button>
          <h1 className="text-xl font-black tracking-[0.12em] uppercase">Handoff guide</h1>
          <p className="text-sm text-muted-foreground">{fill("A \"how to lead this {party}\" guide for a new lead, or for you when roles change.")}</p>
        </div>
        <ShareActions
          emailLabel="Email guide"
          draft={{
            title: "Email the handoff guide",
            description: "The guide is attached as a PDF · sent from your Outlook",
            defaultTo: "",
            // wording-ok: email to other people
            defaultSubject: "How to lead the team: strengths handoff guide",
            // wording-ok: email to other people
            defaultNote: `Hi,\n\nHere's a guide to the team's strengths: how each person works best, how they like to be recognized, and the partnerships in place.\n\n${signOff}`,
            buildHtml: (note) => noteEmailHtml(note),
            pdf: { targetRef: ref, fileName: guild ? `${productName()} handoff guide - ${guild.name}` : `${productName()} handoff guide`, options: fittedPdfOptions(ref) },
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card p-3 text-sm">
        <div className="flex items-center gap-2">
          <Checkbox id="with-quests" checked={withQuests} onCheckedChange={(v) => setWithQuests(v === true)} />
          <Label htmlFor="with-quests" className="font-normal">
            {fill("Include current {quest:many}")}
          </Label>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="size-3.5" />
          {fill("Your private {duel:plain} notes, recognition log and report text are never included.")}
        </p>
      </div>

      <div ref={ref} className="space-y-5 rounded-xl border bg-card p-5">
        <header className="space-y-1 border-b pb-4">
          <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">{productName()} handoff guide</p>
          <h2 className="text-2xl font-black tracking-wide">{guild ? `How to lead ${guild.name}` : fill("How to lead this {party}")}</h2>
          <p className="text-sm text-muted-foreground">
            Prepared {formatDate(localToday(), "MMMM d, yyyy")}
            {me.data?.displayName ? ` by ${me.data.displayName}` : ""} · {included.length}{" "}
            {word("crawler", { many: included.length !== 1, lower: true })}
            {stage ? ` · ${word(guild ? "guild" : "party", { lower: true })} stage: ${stage.label}` : ""}
          </p>
        </header>

        {included.length === 0 ? (
          <p className="text-sm">No one has consent recorded yet, so there's nothing to hand over. Consent is recorded when a profile is added with the person's OK.</p>
        ) : (
          <>
            <section aria-labelledby="ho-party" className="space-y-2">
              <h3 id="ho-party" className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                {guild ? fill("The {guild}") : fill("The {party}")}
              </h3>
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {DOMAINS.map((d) => (
                  <li key={d} className="inline-flex items-center gap-1.5">
                    <DomainDot domain={d} />
                    {d}: {counts[d]} of {included.length * 5} top-5 themes
                  </li>
                ))}
              </ul>
              {lightest && (
                <p className="text-sm">
                  <span className="font-semibold">Watch for: </span>
                  {DOMAIN_GAP_MOVE[lightest]}
                </p>
              )}
              {stage && (
                <p className="text-sm">
                  <span className="font-semibold">At the {stage.label.toLowerCase()} stage: </span>
                  {stage.leader}
                </p>
              )}
              {principles && (
                <p className="text-sm">
                  <span className="font-semibold">How it leads: </span>
                  {PRINCIPLES.map((pr) => `${pr.label} ${Math.round(principles.share[pr.id] * 100)}%`).join(" · ")}.{" "}
                  {uncovered.length > 0
                    ? `No one carries ${uncovered
                        .slice(0, 2)
                        .map((x) => x.practice.label.charAt(0).toLowerCase() + x.practice.label.slice(1))
                        .join(" or ")} naturally yet, so plan for it.`
                    : "Every leadership practice has someone who carries it naturally."}
                  {included.some((p) => p.themes.length < 10) && " Based on the top themes on file."}
                </p>
              )}
            </section>

            <section aria-labelledby="ho-people" className="space-y-2">
              <h3 id="ho-people" className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                {fill("Each {crawler}")}
              </h3>
              <div className="grid gap-3 lg:grid-cols-2">
                {included.map((p) => (
                  <PersonGuide key={p.name} person={p} quest={questFor(p.name)} />
                ))}
              </div>
            </section>

            <section aria-labelledby="ho-alliances" className="space-y-1">
              <h3 id="ho-alliances" className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                {fill("Active {alliance:many}")}
              </h3>
              {alliances.length === 0 ? (
                <p className="text-sm text-muted-foreground">None right now.</p>
              ) : (
                <ul className="list-disc space-y-0.5 pl-5 text-sm">
                  {alliances.map((h) => (
                    <li key={h.key}>
                      <NamesWithClass names={h.names} />
                      {h.date ? ` · since ${formatDate(h.date, "MMM yyyy")}` : ""}
                      {h.note ? ` · ${h.note}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <footer className="border-t pt-3 text-xs text-muted-foreground">
          {fill("Describes how people tend to work, not performance. Shared with each person's consent. Talk with each {crawler} to confirm what still fits.")}
        </footer>
      </div>

      {excluded.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Not included (no consent recorded): {excluded.map((p) => p.name).join(", ")}.
        </p>
      )}
    </div>
  );
}

export function HandoffPage() {
  return <WithRoster>{(roster) => <HandoffView roster={roster} />}</WithRoster>;
}
