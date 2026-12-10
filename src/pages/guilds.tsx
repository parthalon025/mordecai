import { useState, type FormEvent } from "react";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Network, Pencil, Plus, Signpost, Trash2 } from "lucide-react";
import { namesMatch } from "@/lib/names";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, DomainDot } from "@/components/strengths/primitives";
import { BadgePicker, GuildBadge } from "@/components/strengths/guild-badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WithRoster } from "@/components/strengths/with-roster";
import { useConfirm } from "@/hooks/use-confirm";
import { useDirectoryTeam } from "@/hooks/use-directory";
import { useGuildChanges, useReach, useSaveReach, useSharedGuilds } from "@/hooks/use-guilds";
import { STAGES } from "@/lib/coaching";
import { todayIso } from "@/lib/development";
import { ORG_MAX_DEPTH, ORG_MAX_PEOPLE } from "@/lib/directory";
import { DEFAULT_TAG_BADGE, guildNameTaken, type Guild, type TagGuild } from "@/lib/guilds";
import { DOMAINS, DOMAIN_HEX, domainCounts, type Person, type Roster } from "@/lib/roster";
import { useAppStore } from "@/lib/store";
import { DOMAIN_CLASS } from "@/lib/fun";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { fill, word } from "@/lib/skin";

/* ---------- Reach: direct reports or whole organization ---------- */

function ReachCard() {
  const reach = useReach();
  const saveReach = useSaveReach();
  const { team, isPending } = useDirectoryTeam();
  const [value, setValue] = useState<"reports" | "org" | null>(null);
  const current = value ?? reach;
  const managesPeople = team?.source === "reports" || team?.source === "org";

  return (
    <section aria-labelledby="reach-heading" className="rounded-xl border bg-card p-4">
      <h2 id="reach-heading" className="flex items-center gap-2 text-base font-semibold">
        <Network aria-hidden="true" className="size-4 text-primary" />
        {fill("Who your {party} covers")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {fill("From your organization chart in Microsoft Entra ID (each person's manager). It shows reporting lines only, not dotted-line or project groups. Use your own {guild:many} below for those.")}
      </p>
      <RadioGroup
        value={current}
        onValueChange={(v) => {
          const next = v as "reports" | "org";
          setValue(next);
          saveReach(next, () => {
            setValue(null);
            toast.error("Couldn't save this to OneDrive. Try again.");
          });
        }}
        className="mt-3 grid gap-2 md:grid-cols-2"
      >
        <Label htmlFor="reach-reports" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary">
          <RadioGroupItem id="reach-reports" value="reports" className="mt-0.5" />
          <span>
            <span className="block font-semibold">My direct reports</span>
            <span className="block text-sm text-muted-foreground">The people who report to you.</span>
          </span>
        </Label>
        <Label
          htmlFor="reach-org"
          className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
        >
          <RadioGroupItem id="reach-org" value="org" className="mt-0.5" disabled={!isPending && !managesPeople && current !== "org"} />
          <span>
            <span className="block font-semibold">My whole organization</span>
            <span className="block text-sm text-muted-foreground">
              {fill("Everyone under you, at every level. Each of your direct reports who manages people becomes {guild:a}.")}
            </span>
          </span>
        </Label>
      </RadioGroup>
      {current === "org" && team?.truncated && (
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
          Your organization is larger than {ORG_MAX_PEOPLE} people or {ORG_MAX_DEPTH} levels, so only part of it is shown.
        </p>
      )}
      {!isPending && !managesPeople && (
        <p className="mt-2 text-sm text-muted-foreground">No direct reports found for you, so the whole-organization view isn't available.</p>
      )}
    </section>
  );
}

/* ---------- Guild card ---------- */

function DomainMix({ people }: { people: Person[] }) {
  const counts = DOMAINS.map((d) => ({ d, n: people.reduce((s, p) => s + domainCounts(p.themes, 5)[d], 0) }));
  const total = counts.reduce((s, c) => s + c.n, 0);
  if (total === 0) return null;
  return (
    <div className="space-y-1">
      <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Top-5 themes by domain: ${counts.map((c) => `${c.d} ${c.n}`).join(", ")}`}>
        {counts.map((c) => (
          <div key={c.d} style={{ width: `${(c.n / total) * 100}%`, backgroundColor: DOMAIN_HEX[c.d].bright }} />
        ))}
      </div>
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        {counts.map((c) => (
          <span key={c.d} className="inline-flex items-center gap-1">
            <DomainDot domain={c.d} />
            {c.n}
          </span>
        ))}
      </p>
    </div>
  );
}

function GuildCard({
  guild,
  people,
  onEdit,
  onDelete,
}: {
  guild: Guild;
  people: Person[];
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const navigate = useNavigate();
  const setScopeKey = useAppStore((s) => s.setScopeKey);
  const members = people.filter((p) => guild.members.includes(p.name));
  const stage = STAGES.find((s) => s.id === guild.stage);
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <GuildBadge badge={guild.badge} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="wrap-anywhere text-base font-bold">{guild.name}</h3>
          <p className="text-xs text-muted-foreground">
            {guild.kind === "org"
              ? `Org chart · ${members.length} of ${guild.orgSize ?? members.length} with a profile`
              : fill`Your {guild} · ${members.length} ${word("crawler", { many: members.length !== 1, lower: true })}`}
            {stage ? ` · ${stage.label}` : ""}
          </p>
        </div>
      </div>
      {members.length > 0 ? (
        <ul className="flex flex-wrap gap-1" aria-label={`${guild.name} members`}>
          {members.slice(0, 8).map((p) => (
            <li key={p.name} title={`${p.name}${p.dominantDomains[0] ? ` · ${DOMAIN_CLASS[p.dominantDomains[0]]?.cls ?? ""}` : ""}`}>
              <Avatar name={p.name} size="sm" domain={p.dominantDomains[0]} />
              <span className="sr-only">{p.name}</span>
            </li>
          ))}
          {members.length > 8 && <li className="self-center text-xs text-muted-foreground">+{members.length - 8}</li>}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {guild.kind === "org" ? `No one in ${guild.lead}'s organization has a profile yet.` : "No members yet."}
        </p>
      )}
      <DomainMix people={members} />
      <div className="mt-auto flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={members.length === 0}
          onClick={() => {
            setScopeKey(guild.key);
            navigate("/");
          }}
          aria-label={`Open ${guild.name}`}
        >
          {fill("Open {guild}")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
        {guild.kind === "org" && <OrgBadgeButton guild={guild} />}
        {onEdit && (
          <Button size="sm" variant="outline" onClick={onEdit} aria-label={`Edit ${guild.name}`}>
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </Button>
        )}
        {onDelete && (
          <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Delete ${guild.name}`}>
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}

/** Org-chart guilds can't be renamed, but their badge can be chosen. */
function OrgBadgeButton({ guild }: { guild: Guild }) {
  const { badge } = useGuildChanges();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(guild.badge);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setValue(guild.badge);
      }}
    >
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Choose a badge for ${guild.name}`}>
          <Pencil aria-hidden="true" className="size-4" />
          Badge
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[22rem] space-y-3">
        <BadgePicker value={value} onChange={setValue} idPrefix={`org-${guild.key.slice(4)}`} />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={badge.isPending || value === guild.badge}
            onClick={() =>
              badge.mutate(
                { key: guild.key, badge: value, oldBadge: guild.badge },
                {
                  onSuccess: () => {
                    toast.success("Badge saved", { description: guild.name });
                    setOpen(false);
                  },
                  onError: () => toast.error("Couldn't save the badge to OneDrive. Try again."),
                },
              )
            }
          >
            Save badge
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ---------- Create / edit ---------- */

function GuildDialog({
  open,
  onOpenChange,
  people,
  existing,
  allTags,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  people: Person[];
  existing: TagGuild | null;
  allTags: TagGuild[];
}) {
  const { create, update } = useGuildChanges();
  const [name, setName] = useState(existing?.name ?? "");
  const [members, setMembers] = useState<string[]>(
    existing ? people.filter((p) => existing.members.some((m) => namesMatch(m, p.name))).map((p) => p.name) : [],
  );
  const [filter, setFilter] = useState("");
  const [badge, setBadge] = useState(existing?.badge ?? DEFAULT_TAG_BADGE);
  const taken = !!name.trim() && guildNameTaken(allTags, name, existing?.id);
  const busy = create.isPending || update.isPending;
    // name-ok: a search box filter (a substring), not a match against the roster
  const shown = people.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || taken) return;
    const onError = (err: Error) => toast.error(err.message.includes("already exists") ? err.message : fill("Couldn't save the {guild} to OneDrive. Try again."));
    if (existing) {
      update.mutate(
        { id: existing.id, patch: { name: name.trim(), members, badge }, oldBadge: existing.badge },
        { onSuccess: () => (toast.success(fill("{Guild} saved"), { description: name.trim() }), onOpenChange(false)), onError },
      );
    } else {
      create.mutate(
        { name: name.trim(), members, today: todayIso(), badge },
        { onSuccess: () => (toast.success(fill("{Guild} formed"), { description: name.trim() }), onOpenChange(false)), onError },
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : fill("Form {guild:a}")}</DialogTitle>
          <DialogDescription>{fill("A group inside your {party}, such as an account group, pod or project. People can be in more than one {guild}.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="guild-name">{fill("{Guild} name")}</Label>
            <Input id="guild-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoso account" maxLength={60} aria-invalid={taken} />
            {taken && <p className="text-sm text-destructive">{fill("{Guild:a} with that name already exists.")}</p>}
          </div>
          <BadgePicker value={badge} onChange={setBadge} idPrefix="guild-badge" />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Members · {members.length}</legend>
            {people.length > 10 && (
              <Input aria-label={fill("Filter {crawler:many}")} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" className="h-8" />
            )}
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
              {shown.map((p) => {
                const id = `gm-${p.name.replace(/\W+/g, "-")}`;
                return (
                  <li key={p.name} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={members.includes(p.name)}
                      onCheckedChange={(v) => setMembers((cur) => (v === true ? [...cur, p.name] : cur.filter((m) => m !== p.name)))}
                    />
                    <Label htmlFor={id} className="font-normal">
                      <span>{p.name}</span>
                      <ClassTag domain={p.dominantDomains[0]} />
                    </Label>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="text-sm text-muted-foreground">{fill("No {crawler:many} match.")}</li>}
            </ul>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || taken || busy}>
              {existing ? fill("Save {guild}") : fill("Form {guild}")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Page ---------- */

function GuildsView({ roster }: { roster: Roster }) {
  const { guilds, tagFile, isPending, error } = useSharedGuilds();
  const reach = useReach();
  const { remove } = useGuildChanges();
  const confirm = useConfirm();
  const scopeKey = useAppStore((s) => s.scopeKey);
  const setScopeKey = useAppStore((s) => s.setScopeKey);
  const [dialog, setDialog] = useState<{ open: boolean; existing: TagGuild | null; session: number }>({ open: false, existing: null, session: 0 });
  const org = guilds.filter((g) => g.kind === "org");
  const tags = guilds.filter((g) => g.kind === "tag");

  async function onDelete(g: Guild) {
    const ok = await confirm({
      title: `Delete ${g.name}?`,
      description: fill("The {guild} and its stage are removed. Its {crawler:many}, {quest:many} and {alliance:many} stay in the {party}."),
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    remove.mutate({ id: g.key.slice(4), badge: g.badge }, {
      onSuccess: () => {
        if (scopeKey === g.key) setScopeKey("");
        toast.success(fill("{Guild} deleted"), { description: g.name });
      },
      onError: () => toast.error("Couldn't update OneDrive. Try again."),
    });
  }

  const openDialog = (existing: TagGuild | null) => setDialog((d) => ({ open: true, existing, session: d.session + 1 }));

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        <div>
          <h1 className="text-xl font-black tracking-[0.12em] uppercase">{fill("{Guild:many}")}</h1>
          <p className="text-sm text-muted-foreground">
            {fill("Groups inside your {party}. Open {guild:a} to get its own overview, This week, insights, {alliance:many}, tactics and handoff guide.")}
          </p>
        </div>
        <Button onClick={() => openDialog(null)}>
          <Plus aria-hidden="true" className="size-4" />
          {fill("Form {guild:a}")}
        </Button>
      </div>

      <ReachCard />

      <p className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-sm">
        <Signpost aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>
          {fill("{Guild:many} are where informal leadership happens. Anyone can lead one, IC or manager, so {guild:a} is a natural next move for {crawler:a} on the Lead path (expand informal leadership). Whoever leads it owns the work and how the {guild} works together: Align, Act, Adapt.")}
        </span>
      </p>

      {error && <p className="text-sm text-destructive">{fill("Couldn't load every {guild}. Use Refresh to try again.")}</p>}

      {reach === "org" && (
        <section aria-labelledby="org-guilds-heading" className="space-y-2">
          <h2 id="org-guilds-heading" className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            From your org chart · {isPending ? "…" : org.length}
          </h2>
          {isPending ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-44 rounded-xl" />
              <Skeleton className="h-44 rounded-xl" />
            </div>
          ) : org.length === 0 ? (
            <p className="text-sm text-muted-foreground">{fill("None of your direct reports manage people, so there are no org-chart {guild:many}.")}</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {org.map((g) => (
                <GuildCard key={g.key} guild={g} people={roster.people} />
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="tag-guilds-heading" className="space-y-2">
        <h2 id="tag-guilds-heading" className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
          {fill("Your {guild:many} ·")}{" "}{tags.length}
        </h2>
        {tags.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center">
            <p className="font-semibold">{fill("No {guild:many} yet")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{fill("Group {crawler:many} by account, pod or project to see each group's strengths on its own.")}</p>
            <Button className="mt-3" variant="outline" onClick={() => openDialog(null)}>
              <Plus aria-hidden="true" className="size-4" />
              {fill("Form {guild:a}")}
            </Button>
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {tags.map((g) => (
              <GuildCard
                key={g.key}
                guild={g}
                people={roster.people}
                onEdit={() => openDialog(tagFile.find((t) => `tag:${t.id}` === g.key) ?? null)}
                onDelete={() => void onDelete(g)}
              />
            ))}
          </ul>
        )}
      </section>

      <GuildDialog
        key={dialog.session}
        open={dialog.open}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        people={roster.people}
        existing={dialog.existing}
        allTags={tagFile}
      />
    </div>
  );
}

export function GuildsPage() {
  return <WithRoster unscoped>{(roster) => <GuildsView roster={roster} />}</WithRoster>;
}
