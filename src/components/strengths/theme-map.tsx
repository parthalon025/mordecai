import { useMemo } from "react";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { Link } from "react-router-dom";
import { Avatar } from "@/components/strengths/primitives";
import { cn } from "@/lib/utils";
import { BAND_LABEL, DOMAINS, DOMAIN_STYLE, DOMAIN_THEMES, bandOf, cellClass, personHref, type Band, type Person } from "@/lib/roster";
import { fill } from "@/lib/skin";

// Gallup-style team grid: one row per person, all 34 themes grouped by domain,
// each cell showing that person's rank and shaded by rank band.
export function ThemeMap({ people }: { people: Person[] }) {
  const ranks = useMemo(
    () => people.map((p) => new Map(p.themes.map((t) => [t.theme, t.rank]))),
    [people],
  );

  return (
    <section aria-labelledby="map-heading" className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b px-4 py-3">
        <h2 id="map-heading" className="text-base font-semibold">
          Stat sheet
        </h2>
        <ul className="flex flex-wrap items-center gap-3 text-xs" aria-label="Rank bands">
          {(["top5", "top10", "middle", "lesser"] as Band[]).map((b) => (
            <li key={b} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("inline-block h-3.5 w-5 rounded-sm", cellClass(b, "Strategic Thinking"))} />
              {BAND_LABEL[b]}
            </li>
          ))}
        </ul>
      </div>
      <div
        role="region"
        aria-labelledby="map-heading"
        tabIndex={0}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
      >
        <table className="w-max border-separate border-spacing-[3px] p-3 text-xs">
          <caption className="sr-only">{fill("CliftonStrengths rank of every theme for each {crawler}, grouped by domain")}</caption>
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className="sticky left-0 z-10 min-w-40 bg-card text-left align-bottom text-sm font-medium">
                {fill("{Crawler}")}
              </th>
              {DOMAINS.map((d) => (
                <th
                  key={d}
                  scope="colgroup"
                  colSpan={DOMAIN_THEMES[d].length}
                  className={cn("border-b-2 pb-1 text-left font-semibold", DOMAIN_STYLE[d].text)}
                  style={{ borderColor: "currentColor" }}
                >
                  {d}
                </th>
              ))}
            </tr>
            <tr>
              {DOMAINS.flatMap((d) =>
                DOMAIN_THEMES[d].map((t) => (
                  <th key={t} scope="col" className="h-28 w-7 align-bottom font-normal">
                    <span className="inline-block rotate-180 whitespace-nowrap text-foreground [writing-mode:vertical-rl]">{t}</span>
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {people.map((p, i) => (
              <tr key={`${p.name}-${i}`}>
                <th scope="row" className="sticky left-0 z-10 bg-card pr-2 text-left">
                  <Link
                    to={personHref(p.name)}
                    className="flex items-center gap-2 rounded-md px-2 py-1 text-sm font-medium hover:bg-muted hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Avatar name={p.name} size="sm" domain={p.dominantDomains[0]} />
                    <span>{p.name}</span>
                    <ClassTag domain={p.dominantDomains[0]} />
                  </Link>
                </th>
                {DOMAINS.flatMap((d) =>
                  DOMAIN_THEMES[d].map((t) => {
                    const rank = ranks[i]!.get(t);
                    return (
                      <td
                        key={t}
                        aria-label={`${t}: ${rank ? `rank ${rank}` : "not reported"}`}
                        className={cn("h-8 w-7 rounded-sm text-center tabular-nums", cellClass(bandOf(rank), d))}
                      >
                        {rank ?? "–"}
                      </td>
                    );
                  }),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
