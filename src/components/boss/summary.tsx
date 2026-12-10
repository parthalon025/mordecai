import { Link } from "react-router-dom";
import { DoorOpen, Target } from "lucide-react";
import { Disclosure } from "@/components/strengths/disclosure";
import { Private } from "@/components/strengths/private";
import { ThemeChip } from "@/components/boss/parts";
import { useBossSignals } from "@/hooks/use-boss-insights";
import { calledUpon, calledUponLines } from "@/lib/boss-integrations";
import { DOMAINS, type Person } from "@/lib/roster";
import { labelWord, midWord } from "@/lib/skin";

/** The Party page's Bestiary summary: closed by default, with a one-line summary. */
export function BestiarySummary() {
  const { data } = useBossSignals();
  if (!data || data.b.sessions === 0) return null;
  const top = data.b.rows.slice(0, 5);
  const doms = [...DOMAINS].sort((a, b) => data.b.split[b] - data.b.split[a]);
  const crit = data.rows.filter((r) => r.zone === "Critical gap");
  return (
    <Disclosure
      id="bestiary-summary"
      title={`${labelWord("bestiary")} · what the work calls on`}
      icon={<DoorOpen aria-hidden="true" className="size-4 text-primary" />}
      summary={`Top: ${top
        .slice(0, 3)
        .map((r) => r.theme)
        .join(", ")} · ${crit.length ? `${crit.length} critical ${crit.length === 1 ? "gap" : "gaps"}` : "no critical gaps"} · ${data.b.sessions} ${labelWord("bossRoom", data.b.sessions !== 1)}, confidence ${data.b.confidence}`}
    >
      <div className="mt-3 grid gap-4 text-sm md:grid-cols-3">
        <div>
          <h3 className="mb-1 font-semibold">Most called on</h3>
          <ol className="space-y-0.5">
            {top.map((r) => (
              <li key={r.theme}>
                <ThemeChip theme={r.theme} />
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">By domain</h3>
          <ul className="space-y-0.5">
            {doms.map((d) => (
              <li key={d}>
                {d}: <span className="font-mono">{data.b.split[d]}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">Critical gaps</h3>
          {crit.length ? (
            <ul className="space-y-0.5">
              {crit.map((r) => (
                <li key={r.theme}>
                  <ThemeChip theme={r.theme} /> <span className="text-muted-foreground">· {r.supply.length} with it in {midWord("top5")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">None right now.</p>
          )}
        </div>
      </div>
      <p className="mt-3 text-sm">
        <Link to="/encounters?tab=boss" className="font-medium text-primary underline underline-offset-2">
          Open {midWord("bossRoom", true)}
        </Link>{" "}
        for the full {midWord("bestiary")}, {midWord("gapMap")} and {midWord("growthPlan")}.
      </p>
    </Disclosure>
  );
}

/**
 * On a character sheet: which of the crawler's strengths the work calls on,
 * where they could mentor and the categories they've led. Never their votes,
 * want-to-lead or approach picks. Private, and out of PDFs and emails.
 */
export function CalledUponCard({ person }: { person: Person }) {
  const { data, sessions } = useBossSignals();
  if (!data || data.b.sessions === 0) return null;
  const lines = calledUponLines(calledUpon(person, data.b, data.rows, sessions));
  if (!lines.length) return null;
  return (
    <Private label={`Called upon (${midWord("bossRoom", true)})`}>
      <Disclosure id="called-upon" title={`Called upon · ${labelWord("bossRoom", true)}`} icon={<Target aria-hidden="true" className="size-4 text-primary" />} summary={lines[0]} private>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Disclosure>
    </Private>
  );
}
