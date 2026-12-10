import { useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { FileUp, Swords, Target, Users } from "lucide-react";
import { ConnectorErrorState } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { AddProfileButton } from "@/components/strengths/profile-dialog";
import { useExtraLines } from "@/lib/fun";
import { useRoster } from "@/hooks/use-team-data";
import { useScope } from "@/hooks/use-guilds";
import { scopeRoster } from "@/lib/guilds";
import { useAppStore } from "@/lib/store";
import type { Roster } from "@/lib/roster";
import { fromSkin, fill } from "@/lib/skin";
import { GALLUP_REPORTS } from "@/lib/report-import";

const STEPS = fromSkin(() => [
  { icon: FileUp, title: "Add yourself first", text: fill("Import your own Gallup CliftonStrengths PDF. It unlocks the 'You and them' view for every {crawler}.") },
  { icon: Users, title: fill("Add your {party}"), text: `Import each person's ${GALLUP_REPORTS.either} report, with their OK to share it.` },
  { icon: Target, title: fill("Start {quest:many} and {alliance:many}"), text: fill("Set a development {quest} for each person and pair people whose strengths complement each other.") },
]);

function Onboarding() {
  const setIntroOpen = useAppStore((s) => s.setIntroOpen);
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 lg:py-12">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">{fill("New {party}")}</p>
        <h1 className="text-3xl font-black tracking-wide uppercase">{fill("The {party} is empty")}</h1>
        <p className="text-muted-foreground">{fill("Build a strengths picture of your {party} in three steps.")}</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl border bg-card p-4">
            <s.icon aria-hidden="true" className="mb-3 size-6 text-primary" />
            <p className="font-semibold">
              {i + 1}. {s.title}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setIntroOpen(true)}>
          <Swords aria-hidden="true" className="size-4" />
          Start the walkthrough
        </Button>
        <AddProfileButton label={fill("Add your first {crawler}")} />
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Swords aria-hidden="true" className="size-4" />
          Gallup {GALLUP_REPORTS.either} PDF, or type the themes
        </span>
      </div>
    </div>
  );
}

function EmptyGuild({ name }: { name: string }) {
  const setScopeKey = useAppStore((s) => s.setScopeKey);
  return (
    <div className="mx-auto max-w-xl space-y-3 p-6 text-center lg:py-12">
      <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">{fill("{Guild}")}</p>
      <h1 className="text-2xl font-black tracking-wide">{name} {fill("has no {crawler:many} yet")}</h1>
      <p className="text-muted-foreground">{fill("Add members on the {Guild:many} page, or add {crawler:a} with a profile who belongs here.")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to="/guilds">{fill("Manage {guild:many}")}</Link>
        </Button>
        <Button variant="outline" onClick={() => setScopeKey("")}>
          {fill("View the whole {party}")}
        </Button>
      </div>
    </div>
  );
}

// Loads the roster once for any page and renders the shared loading, error
// and empty states, so each page only handles the populated case. When a
// guild is in view, pages get the guild's slice of the roster (its members and
// alliances made inside it), so every page works the same for a guild as for
// the whole party. `keepName` keeps one person visible even outside the guild.
export function WithRoster({
  children,
  keepName,
  unscoped,
}: {
  children: (roster: Roster) => ReactNode;
  keepName?: string;
  unscoped?: boolean;
}) {
  const query = useRoster();
  const { guild } = useScope();
  const lines = useExtraLines();
  // Memoized so pages get stable arrays and their own memos aren't busted every render.
  const scoped = useMemo(
    () => (query.data && !unscoped ? scopeRoster(query.data, guild, keepName) : query.data),
    [query.data, unscoped, guild, keepName],
  );
  // Keep showing the last good roster if a background refresh fails.
  if (query.data && scoped) {
    if (query.data.people.length === 0) return <Onboarding />;
    if (guild && scoped.people.length === 0) return <EmptyGuild name={guild.name} />;
    return (
      <>
        {query.isError && (
          <p role="alert" className="mx-4 mt-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50 lg:mx-6">
            Couldn't refresh the roster from OneDrive. Showing the last loaded version.
          </p>
        )}
        {children(scoped)}
      </>
    );
  }
  if (query.isError)
    return (
      <div className="p-6">
        <ConnectorErrorState
          error={query.error}
          connector="OneDrive for Business"
          action={
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  return (
    <div role="status" aria-label={fill("Loading {party} strengths")} className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:p-6">
      <div className="space-y-2">
        {lines && <p className="font-mono text-xs text-muted-foreground">{lines.loading}</p>}
        <Skeleton className="h-[28rem] rounded-xl" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
