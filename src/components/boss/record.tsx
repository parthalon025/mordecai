import { anyRevealed } from "@/lib/boss-session-view";
import { useMemo } from "react";
import { DoorOpen, Lock } from "lucide-react";
import { Disclosure } from "@/components/strengths/disclosure";
import { HiddenPlaceholder, usePresentingOn } from "@/components/strengths/private";
import { ThemeChip } from "@/components/boss/parts";
import { useBossRooms, useBossSessions, useGroupContext } from "@/hooks/use-boss";
import { duelNextVignette } from "@/lib/party-read";
import { crawlerRecord, duelQuestions, pct, recordSummary, type CrawlerRecord } from "@/lib/boss-record";
import { DOMAINS, firstName, type Person } from "@/lib/roster";
import { formatDate } from "@/lib/development";
import { CrawlerThinkingMap, useCrawlerMap } from "@/components/boss/thinking-map";
import { duelPrep } from "@/lib/thinking-map";
import { labelWord, lowerWord, midWord } from "@/lib/skin";

function useRecord(person: Person): { rec: CrawlerRecord | null; any: boolean } {
  const sessions = useBossSessions();
  const group = useGroupContext();
  const mail = group.mailOf(person.name);
  const rec = useMemo(() => (sessions.data && mail ? crawlerRecord(mail, sessions.data, person) : null), [sessions.data, mail, person]);
  return { rec, any: anyRevealed(sessions.data ?? []) };
}

const share = (x: number) => `${Math.round(x * 100)}%`;

/** A Crawler's Boss Rooms record: how they read situations across Sessions. Private; never in PDFs or emails. */
export function BossRecordCard({ person }: { person: Person }) {
  const { rec, any } = useRecord(person);
  // Managers who haven't run a Boss Room don't see an empty section on every sheet.
  if (!rec || !any) return null;
  const first = firstName(person.name);
  if (!rec.sessions.length)
    return (
      <Disclosure id="boss-record" private title={labelWord("bossRoomsRecord")} icon={<DoorOpen aria-hidden="true" className="size-4 text-primary" />} summary={recordSummary(rec)}>
        <p className="mt-2 text-sm text-muted-foreground">No {midWord("bossRoom")} votes from {first} yet. Their record starts with their first counted {lowerWord("vote2")}.</p>
      </Disclosure>
    );
  const doms = DOMAINS.filter((d) => rec.approaches[d] > 0).sort((a, b) => rec.approaches[b] - rec.approaches[a]);
  return (
    <Disclosure
      id="boss-record"
      private
      title={
        <>
          {labelWord("bossRoomsRecord")} <span className="font-normal text-muted-foreground">· how {first} reads situations</span>
        </>
      }
      icon={<DoorOpen aria-hidden="true" className="size-4 text-primary" />}
      summary={recordSummary(rec)}
    >
      <div className="mt-3 space-y-3 text-sm">
        {rec.earlyRead && <p className="text-xs text-muted-foreground">Early read: fewer than three Sessions. Look for the pattern before acting on it.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-1 font-semibold">What they pick, compared with the {midWord("party")}</h3>
            <table className="w-full text-left">
              <caption className="sr-only">Strengths {first} picks, as a share of their points and the {midWord("party")}'s points in the same Sessions</caption>
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th scope="col" className="py-1 font-medium">Strength</th>
                  <th scope="col" className="py-1 text-right font-medium">{first}</th>
                  <th scope="col" className="py-1 text-right font-medium">{labelWord("party")}</th>
                </tr>
              </thead>
              <tbody>
                {rec.picks.slice(0, 6).map((p) => (
                  <tr key={p.theme} className="border-t">
                    <th scope="row" className="py-1 font-medium">
                      <ThemeChip theme={p.theme} />
                    </th>
                    <td className="py-1 text-right font-mono tabular-nums">{share(p.mine)}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{share(p.party)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-1.5">
            {rec.brings.length > 0 && (
              <li>
                <span className="font-medium">Brings: </span>
                {rec.brings.join(", ")}, more than the {midWord("party")} does. That's the view {first} adds to a discussion.
              </li>
            )}
            {rec.rarely.length > 0 && (
              <li>
                <span className="font-medium">Rarely picks: </span>
                {rec.rarely.join(", ")}, which the {midWord("party")} leans on. Worth checking they see it when it matters.
              </li>
            )}
            <li>
              <span className="font-medium">Changed their {midWord("loadout")} after the discussion: </span>
              {pct(rec.changed)} {rec.changed.of ? "Sessions" : ""}
            </li>
            {rec.ownTop5.of > 0 && (
              <li>
                <span className="font-medium">#1 pick in their own {midWord("top5")}: </span>
                {pct(rec.ownTop5)} Sessions
              </li>
            )}
            <li>
              <span className="font-medium">#1 matched the room's #1: </span>
              {pct(rec.matchedRoom)} Sessions
            </li>
            {doms.length > 0 && (
              <li>
                <span className="font-medium">Approaches most like them: </span>
                {doms.map((d) => `${d} (${rec.approaches[d]})`).join(", ")}
              </li>
            )}
          </ul>
        </div>
        {rec.want.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">"Want to lead this?" over time</h3>
            <ol className="flex flex-wrap gap-2">
              {rec.want.map((w, i) => (
                <li key={i} className="rounded-md border px-2 py-1 text-xs">
                  {formatDate(w.date, "MMM d")} · {w.title}: <span className="font-mono font-semibold">{w.want} of 5</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <CrawlerThinkingMap person={person} className="border-t pt-3" />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="size-3.5" /> Private to you. Describes how {first} tends to read situations, not performance.
        </p>
      </div>
    </Disclosure>
  );
}

/** Duel prep questions from their newest Boss Rooms. Private, never in the prep PDF or email. */
export function BossDuelQuestions({ person }: { person: Person }) {
  const { rec } = useRecord(person);
  const presenting = usePresentingOn();
  const sessions = useBossSessions();
  const { rooms, trees } = useBossRooms();
  const mail = useGroupContext().mailOf(person.name);
  const next = useMemo(() => (mail && sessions.data ? duelNextVignette(mail, sessions.data, rooms, trees) : null), [mail, sessions.data, rooms, trees]);
  const map = useCrawlerMap(person);
  const qs = rec ? duelQuestions(rec) : [];
  const seen = duelPrep(map);
  if (!qs.length && !next && !seen.length) return null;
  if (presenting) return <HiddenPlaceholder label={`From ${midWord("bossRoom", true)}`} compact className="mx-4 my-3" />;
  return (
    <div className="border-t px-4 py-3" data-pdf-exclude>
      <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
        <DoorOpen aria-hidden="true" className="size-3.5" />
        From {midWord("bossRoom", true)}
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {qs.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ul>
      {next && (
        <p className="mt-2 text-sm" data-testid="duel-next-vignette">
          <span className="font-medium">{labelWord("nextVignette")} for {firstName(person.name)}:</span> {next.title}. {next.reason.replace("their", `${firstName(person.name)}'s`)} Picked here by a fixed rule; nothing goes to AI.
        </p>
      )}
      {seen.length > 0 && (
        <div className="mt-2" data-testid="duel-thinking-map">
          <h4 className="text-xs font-medium text-muted-foreground">From the thinking map (ask what they noticed in these rooms)</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
            {seen.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
