import { capitalize } from "@/lib/text";
import { useMemo, useState } from "react";
import { Lock, Map as MapIcon } from "lucide-react";
import { Disclosure } from "@/components/strengths/disclosure";
import { HiddenPlaceholder, usePresentingOn } from "@/components/strengths/private";
import { useBossSessions, useGroupContext } from "@/hooks/use-boss";
import { crawlerMap, partyMap, type ProblemSetMap } from "@/lib/thinking-map";
import { firstName, type Person } from "@/lib/roster";
import { cn } from "@/lib/utils";
import { labelWord, midWord } from "@/lib/skin";

const LEVEL_LABEL: Record<ProblemSetMap["level"], string> = { all: "All rooms", pressure: "By pressure", category: "By category" };

function MapLevels({ maps, idPrefix }: { maps: ProblemSetMap[]; idPrefix: string }) {
  const [key, setKey] = useState(maps[0]?.key ?? "all");
  const cur = maps.find((m) => m.key === key) ?? maps[0];
  if (!cur) return null;
  const heading = (m: ProblemSetMap) => (m.level === "all" ? "All rooms" : capitalize(m.label));
  return (
    <div className="space-y-2">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Problem set</span>
        <select
          className="min-w-0 max-w-full rounded-md border bg-background px-2 py-1 text-sm"
          value={cur.key}
          onChange={(e) => setKey(e.target.value)}
          aria-controls={`${idPrefix}-statements`}
          data-testid={`${idPrefix}-level`}
        >
          {(["all", "pressure", "category"] as const).map((lvl) => {
            const list = maps.filter((m) => m.level === lvl);
            return list.length ? (
              <optgroup key={lvl} label={LEVEL_LABEL[lvl]}>
                {list.map((m) => (
                  <option key={m.key} value={m.key}>
                    {heading(m)} ({m.sessions}){m.earlyRead ? ", early read" : ""}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
      </label>
      <div id={`${idPrefix}-statements`} aria-live="polite">
        {cur.earlyRead && (
          <p className="text-xs text-amber-300">
            Early read: fewer than three Sessions in {cur.level === "all" ? "all rooms" : cur.label}. Look for the pattern before acting on it.
          </p>
        )}
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm" data-testid={`${idPrefix}-list`}>
          {cur.statements.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        {cur.quotes.length > 0 && (
          <div className="mt-2">
            <h4 className="text-xs font-medium text-muted-foreground">Their why lines (kept until you delete them)</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {cur.quotes.slice(0, 5).map((q) => (
                <li key={q} className="rounded-md border-l-4 bg-muted/50 px-2 py-1">
                  “{q}”
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

const PRIVATE_NOTE = "Private to you. Hidden in Presenting mode, never in PDFs, emails or Gestalt files. A vote is a stated view, not proof of behavior.";

/** The Party's thinking map on the Boss Rooms hub. */
export function PartyThinkingMap() {
  const sessions = useBossSessions();
  const presenting = usePresentingOn();
  const maps = useMemo(() => partyMap(sessions.data ?? []), [sessions.data]);
  if (!maps.length) return null;
  if (presenting) return <HiddenPlaceholder label="Thinking map" />;
  return (
    <div data-pdf-exclude data-testid="party-thinking-map">
      <Disclosure
        id="boss-thinking-map"
        private
        headingLevel={3}
        title={
          <>
            {labelWord("thinkingMap")} <span className="font-normal text-muted-foreground">· how the {midWord("party")} reads situations</span>
          </>
        }
        icon={<MapIcon aria-hidden="true" className="size-4 text-primary" />}
        summary={`${maps[0].sessions} ${maps[0].sessions === 1 ? "Session" : "Sessions"}${maps[0].earlyRead ? " (early read)" : ""}`}
      >
        <div className="mt-3 space-y-2">
          <MapLevels maps={maps} idPrefix="party-map" />
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock aria-hidden="true" className="size-3.5" /> {PRIVATE_NOTE}
          </p>
        </div>
      </Disclosure>
    </div>
  );
}

export function useCrawlerMap(person: Person): ProblemSetMap[] {
  const sessions = useBossSessions();
  const group = useGroupContext();
  const mail = group.mailOf(person.name);
  return useMemo(() => (sessions.data && mail ? crawlerMap(mail, firstName(person.name), sessions.data) : []), [sessions.data, mail, person.name]);
}

/** One Crawler's thinking map, inside their Boss Rooms record. */
export function CrawlerThinkingMap({ person, className }: { person: Person; className?: string }) {
  const maps = useCrawlerMap(person);
  const presenting = usePresentingOn();
  if (!maps.length) return null;
  if (presenting) return <HiddenPlaceholder label="Thinking map" compact className={className} />;
  return (
    <section aria-labelledby="crawler-map-h" className={cn("space-y-2", className)} data-pdf-exclude data-testid="crawler-thinking-map">
      <h3 id="crawler-map-h" className="flex items-center gap-1.5 font-semibold">
        <MapIcon aria-hidden="true" className="size-4 text-primary" /> Thinking map
        <span className="font-normal text-muted-foreground">· how {firstName(person.name)} reads situations</span>
      </h3>
      <MapLevels maps={maps} idPrefix="crawler-map" />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3.5" /> {PRIVATE_NOTE}
      </p>
    </section>
  );
}
