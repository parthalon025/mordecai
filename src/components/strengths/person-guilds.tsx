import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { GuildBadge } from "@/components/strengths/guild-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useGuildChanges, useSharedGuilds } from "@/hooks/use-guilds";
import { todayIso } from "@/lib/development";
import { guildNameTaken } from "@/lib/guilds";
import { firstName, type Person } from "@/lib/roster";
import { fill } from "@/lib/skin";

/** The guilds a crawler is in, with a quick way to add them to one. */
export function PersonGuilds({ person }: { person: Person }) {
  const { guilds, tagFile } = useSharedGuilds();
  const { member, create } = useGuildChanges();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const mine = guilds.filter((g) => g.members.includes(person.name));
  const tags = guilds.filter((g) => g.kind === "tag");
  const taken = !!newName.trim() && guildNameTaken(tagFile, newName);
  const first = firstName(person.name);
  const fail = () => toast.error("Couldn't update OneDrive. Try again.");

  function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || taken) return;
    create.mutate(
      { name: newName.trim(), members: [person.name], today: todayIso() },
      {
        onSuccess: () => {
          toast.success(fill("{Guild} formed"), { description: `${newName.trim()} · with ${person.name}` });
          setNewName("");
        },
        onError: fail,
      },
    );
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-pdf-exclude>
      <span className="text-xs text-muted-foreground">{fill("{Guild:many}:")}</span>
      {mine.length === 0 && <span className="text-xs text-muted-foreground">none</span>}
      {mine.map((g) => (
        <span key={g.key} className="inline-flex items-center gap-1 rounded-full border border-primary/40 py-0.5 pr-2 pl-0.5 text-xs">
          <GuildBadge badge={g.badge} />
          {g.name}
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" aria-label={fill`Change ${first}'s {guild:many}`}>
            <Plus aria-hidden="true" className="size-3" />
            {fill("{Guild:many}")}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3">
          <p className="text-sm font-semibold">{first}{fill("'s {guild:many}")}</p>
          {tags.length > 0 ? (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {tags.map((g) => {
                const id = `pg-${g.key.replace(/\W+/g, "-")}`;
                return (
                  <li key={g.key} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={g.members.includes(person.name)}
                      disabled={member.isPending}
                      onCheckedChange={(v) => member.mutate({ id: g.key.slice(4), name: person.name, member: v === true }, { onError: fail })}
                    />
                    <Label htmlFor={id} className="font-normal">
                      <GuildBadge badge={g.badge} />
                      {g.name}
                    </Label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{fill("No {guild:many} yet.")}</p>
          )}
          {guilds.some((g) => g.kind === "org") && (
            <p className="text-xs text-muted-foreground">{fill("Org-chart {guild:many} follow reporting lines and can't be changed here.")}</p>
          )}
          <form onSubmit={onCreate} className="space-y-1.5 border-t pt-3">
            <Label htmlFor="new-guild">{fill("New {guild} with")}{" "}{first}</Label>
            <div className="flex gap-2">
              <Input id="new-guild" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Account or pod name" className="h-8" maxLength={60} />
              <Button type="submit" size="sm" disabled={!newName.trim() || taken || create.isPending}>
                Form
              </Button>
            </div>
            {taken && <p className="text-xs text-destructive">{fill("That {guild} already exists. Tick it above.")}</p>}
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
