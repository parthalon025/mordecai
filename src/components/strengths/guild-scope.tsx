import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { GuildBadge } from "@/components/strengths/guild-badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useScope } from "@/hooks/use-guilds";
import { useRoster } from "@/hooks/use-team-data";
import { fill } from "@/lib/skin";

const WHOLE = "__party";

/** "Viewing: whole party / a guild" bar; only shown once guilds exist. */
export function GuildScopeBar() {
  const roster = useRoster();
  const { guild, guilds, setScopeKey } = useScope();
  if (!roster.data || roster.data.people.length === 0 || guilds.length === 0) return null;
  const org = guilds.filter((g) => g.kind === "org");
  const tags = guilds.filter((g) => g.kind === "tag");

  return (
    <div
      className={
        guild
          ? "flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-primary/40 bg-primary/10 px-4 py-2 lg:px-6"
          : "flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2 lg:px-6"
      }
      data-pdf-exclude
    >
      <label htmlFor="scope-select" className="font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">
        Viewing
      </label>
      <Select value={guild?.key ?? WHOLE} onValueChange={(v) => setScopeKey(v === WHOLE ? "" : v)}>
        <SelectTrigger id="scope-select" size="sm" className="w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={WHOLE}>{fill("Whole {party} ·")}{" "}{roster.data.people.length}</SelectItem>
          {org.length > 0 && (
            <SelectGroup>
              <SelectLabel>From your org chart</SelectLabel>
              {org.map((g) => (
                <SelectItem key={g.key} value={g.key}>
                  <span className="flex items-center gap-2">
                    <GuildBadge badge={g.badge} />
                    {g.name} · {g.members.length}
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          {tags.length > 0 && (
            <SelectGroup>
              <SelectLabel>{fill("Your {guild:many}")}</SelectLabel>
              {tags.map((g) => (
                <SelectItem key={g.key} value={g.key}>
                  <span className="flex items-center gap-2">
                    <GuildBadge badge={g.badge} />
                    {g.name} · {g.members.length}
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
      {guild ? (
        <>
          <span className="inline-flex items-center gap-1.5 text-sm">
            <GuildBadge badge={guild.badge} size="md" />
            Every page shows {guild.name} only.
          </span>
          <Button size="sm" variant="ghost" onClick={() => setScopeKey("")}>
            <X aria-hidden="true" className="size-4" />
            {fill("Back to whole {party}")}
          </Button>
        </>
      ) : (
        <Link to="/guilds" className="text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          {fill("Manage {guild:many}")}
        </Link>
      )}
    </div>
  );
}
