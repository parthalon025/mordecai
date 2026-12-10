import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuildBadge } from "@/components/strengths/guild-badge";
import { DomainDot } from "@/components/strengths/primitives";
import { useSharedGuilds } from "@/hooks/use-guilds";
import { DOMAINS, domainCounts, type Domain, type Roster } from "@/lib/roster";
import { useAppStore } from "@/lib/store";
import { fill, word } from "@/lib/skin";

function leadDomain(roster: Roster, members: string[]): Domain | null {
  const people = roster.people.filter((p) => members.includes(p.name));
  if (people.length === 0) return null;
  const totals = DOMAINS.map((d) => ({ d, n: people.reduce((s, p) => s + domainCounts(p.themes, 5)[d], 0) }));
  return totals.reduce((m, x) => (x.n > m.n ? x : m)).d;
}

/** The party's guilds at a glance, on the overview. Opening one scopes every page to it. */
export function GuildsStrip({ roster }: { roster: Roster }) {
  const { guilds, isPending } = useSharedGuilds();
  const setScopeKey = useAppStore((s) => s.setScopeKey);
  const navigate = useNavigate();
  if (isPending && guilds.length === 0) return null;

  return (
    <section aria-labelledby="guilds-strip-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="guilds-strip-heading" className="text-base font-semibold">
          {fill("{Guild:many}")}{" "}<span className="font-normal text-muted-foreground">· {guilds.length}</span>
        </h2>
        <Button asChild size="sm" variant="ghost">
          <Link to="/guilds">
            {guilds.length ? fill("Manage {guild:many}") : fill("Form {guild:a}")}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </div>
      {guilds.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {fill("Group {crawler:many} by account, pod or project, or switch on your whole organization to get {guild:a} for each of your leads.")}
          <Link to="/guilds" className="ml-1 inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
            <Plus aria-hidden="true" className="size-3.5" />
            Form one
          </Link>
        </p>
      ) : (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {guilds.map((g) => {
            const d = leadDomain(roster, g.members);
            return (
              <li key={g.key}>
                <button
                  type="button"
                  disabled={g.members.length === 0}
                  onClick={() => {
                    setScopeKey(g.key);
                    navigate("/");
                  }}
                  aria-label={`Open ${g.name}, ${g.members.length} ${word("crawler", { many: g.members.length !== 1, lower: true })}`}
                  className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left hover:border-primary/60 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <GuildBadge badge={g.badge} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block wrap-anywhere text-sm font-semibold">{g.name}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {g.members.length} {word("crawler", { many: g.members.length !== 1, lower: true })}
                      {d && (
                        <>
                          <span aria-hidden="true">·</span>
                          <DomainDot domain={d} />
                          {d}
                        </>
                      )}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
