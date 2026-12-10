import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Gift, Lock, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClaims, useLoot, useLootActions } from "@/hooks/use-loot";
import { useNotes } from "@/hooks/use-team-data";
import { KIND, LOOT_KINDS, lootView, type LootBox, type LootContext, type Rarity, type SheetPlace } from "@/lib/loot";
import { readLoot } from "@/lib/loot-reader";
import { localToday } from "@/lib/day";
import { notesFor } from "@/lib/manager-notes";
import { formatDate } from "@/lib/development";
import { firstName, personHref, type Person } from "@/lib/roster";
import { PRINCIPLES } from "@/lib/leadership";
import { cn } from "@/lib/utils";
import { extraLines, useExtraLines, useFun } from "@/lib/fun";
import { announceBox, checkLine, emptyLine } from "@/lib/loot-announcer";
import { toast } from "sonner";
import { GESTALT_SET_UP } from "@/lib/gestalt-settings";
import { Disclosure } from "@/components/strengths/disclosure";
import { fromSkin, fill } from "@/lib/skin";

// Loot boxes (Gestalt's suggestions), shown where they belong. Private to the
// manager: never in PDFs, emails or the handoff guide.

const RARITY_STYLE: Record<Rarity, { label: string; chip: string; edge: string }> = fromSkin(({ labels: { rarities: RARITY_WORDS } }) => ({
  legendary: { label: RARITY_WORDS.legendary, chip: "bg-fuchsia-600 text-white", edge: "border-l-fuchsia-500" },
  gold: { label: RARITY_WORDS.gold, chip: "bg-yellow-400 text-zinc-950", edge: "border-l-yellow-400" },
  silver: { label: RARITY_WORDS.silver, chip: "bg-zinc-300 text-zinc-950", edge: "border-l-zinc-300" },
  bronze: { label: RARITY_WORDS.bronze, chip: "bg-amber-700 text-white", edge: "border-l-amber-700" },
}));

/** "5 new: 2 Legendary · 1 Gold · 2 Silver" in the Skin's grade names, or "Nothing new". */
function rarityLine(fresh: LootBox[]): string {
  if (!fresh.length) return "Nothing new";
  const parts = (["legendary", "gold", "silver", "bronze"] as Rarity[])
    .map((r) => ({ r, n: fresh.filter((b) => b.rarity === r).length }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.n} ${RARITY_STYLE[x.r].label}`);
  return `${fresh.length} new: ${parts.join(" · ")}`;
}

const lastOf = (xs: { date: string }[]) => xs.reduce((m, x) => (x.date > m ? x.date : m), "");

function useLootContext(): LootContext {
  const notes = useNotes();
  return useMemo(
    () => ({
      lastDuel: (name: string) => lastOf(notesFor(notes.data, name).notes),
      lastRecognition: (name: string) => lastOf(notesFor(notes.data, name).recognitions),
    }),
    [notes.data],
  );
}

function Names({ names }: { names: string[] }) {
  if (!names.length) return <span>{fill("Whole {party}")}</span>;
  return (
    <>
      {names.map((n, i) => (
        <span key={n}>
          {i > 0 && " + "}
          <Link to={personHref(n)} className="text-primary underline-offset-4 hover:underline">
            {n}
          </Link>
        </span>
      ))}
    </>
  );
}

function BoxDetails({ box, showNames }: { box: LootBox; showNames: boolean }) {
  const r = RARITY_STYLE[box.rarity];
  const principle = PRINCIPLES.find((p) => p.id === box.principle);
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className={cn("rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase", r.chip)}>{r.label} box</span>
        <span className="font-medium text-foreground">{KIND[box.kind].label}</span>
        {showNames && (
          <span>
            · <Names names={box.about} />
          </span>
        )}
        {box.created && <span>· {formatDate(box.created, "MMM d")}</span>}
      </p>
      <p className="mt-1.5 text-sm font-semibold">{box.title}</p>
      <p className="mt-1 text-sm whitespace-pre-line">{box.text}</p>
      {(box.themes.length > 0 || principle) && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {box.themes.length > 0 && <>Themes: {box.themes.join(", ")}</>}
          {box.themes.length > 0 && principle && " · "}
          {principle && <>Principle: {principle.label}</>}
        </p>
      )}
    </>
  );
}

function FreshBox({ box, showNames }: { box: LootBox; showNames: boolean }) {
  const actions = useLootActions();
  const voice = useFun((s) => s.enabled);
  const k = KIND[box.kind];
  return (
    <li className={cn("rounded-lg border border-l-4 bg-card p-3", RARITY_STYLE[box.rarity].edge)}>
      {voice && (
        <p className="mb-2 border-b border-dashed pb-2 font-mono text-xs leading-relaxed text-primary">
          <span className="sr-only">{fill("{TheSystem} announces:")}{" "}</span>
          {announceBox(box)}
        </p>
      )}
      <BoxDetails box={box} showNames={showNames} />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => actions.claim(box)} disabled={actions.pending} aria-label={`${k.claim}: ${box.title}`}>
          <Gift aria-hidden="true" className="size-4" />
          {k.claim}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => actions.toss(box)} disabled={actions.pending} aria-label={`Toss: ${box.title}`}>
          <Trash2 aria-hidden="true" className="size-4" />
          Toss
        </Button>
      </div>
    </li>
  );
}

const KEPT_LABEL: Record<string, string> = fromSkin(() => ({
  duel: fill("Ask in your next {duel:plain}"),
  recognition: "Recognize when you can",
}));

function KeptBox({ box, showNames }: { box: LootBox & { claimedOn: string }; showNames: boolean }) {
  const actions = useLootActions();
  return (
    <li className="rounded-lg border p-3">
      <p className="text-xs font-medium text-primary">
        {KEPT_LABEL[box.kind] ?? "Kept"} · claimed {formatDate(box.claimedOn, "MMM d")}
      </p>
      <BoxDetails box={box} showNames={showNames} />
      <Button size="sm" variant="ghost" className="mt-1" onClick={() => actions.remove(box)} aria-label={`Remove: ${box.title}`}>
        Remove
      </Button>
    </li>
  );
}

/** Loot for one crawler, in one group of their character sheet. */
export function CrawlerLoot({ person, place }: { person: Person; place: SheetPlace }) {
  const { loot } = useLoot();
  const claims = useClaims();
  const ctx = useLootContext();
  const kinds = LOOT_KINDS.filter((k) => k.place === place).map((k) => k.id);
  if (!loot || !claims.data) return null;
  const view = lootView(loot.boxes, claims.data, ctx, { person: person.name, kinds });
  if (!view.fresh.length && !view.kept.length) return null;
  const first = firstName(person.name);
  const kept = view.kept.length;
  return (
    <Disclosure
      id={`loot-${place}`}
      private
      className="border-primary/40"
      icon={<Gift aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          {fill("{LootBox:many}")}{" "}<span className="font-normal text-muted-foreground">· Gestalt's suggestions for {first}</span>
          {view.fresh.length > 0 && <span className="ml-2 rounded-full bg-primary px-2 text-xs text-primary-foreground">{view.fresh.length} new</span>}
        </>
      }
      summary={rarityLine(view.fresh) + (kept ? ` · ${kept} kept` : "")}
    >
      {view.fresh.length > 0 && (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {view.fresh.map((b) => (
            <FreshBox key={b.id} box={b} showNames={b.about.length > 1} />
          ))}
        </ul>
      )}
      {view.kept.length > 0 && (
        <ul className="mt-3 grid gap-3 md:grid-cols-2" aria-label={fill("Claimed {lootBox:many}")}>
          {view.kept.map((b) => (
            <KeptBox key={b.id} box={b} showNames={b.about.length > 1} />
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3" />
        Private to you. Claim what helps and toss the rest.
      </p>
    </Disclosure>
  );
}

/** Every unopened box for the crawlers on screen, plus kept loot for the whole party. */
export function PartyLoot({ people }: { people: Person[] }) {
  const { loot, isError, refetch, isFetching } = useLoot();
  const voice = useFun((s) => s.enabled);
  const lines = useExtraLines();
  const claims = useClaims();
  const ctx = useLootContext();
  const names = useMemo(() => new Set(people.map((p) => p.name)), [people]);
  if (!loot && !isError) return null;
  const fresh = loot && claims.data ? lootView(loot.boxes, claims.data, ctx, { inScope: (n) => names.has(n) }).fresh : [];
  const kept = loot && claims.data ? lootView(loot.boxes, claims.data, ctx, { partyWideOnly: true }).kept : [];
  const counts = (["legendary", "gold", "silver", "bronze"] as Rarity[])
    .map((r) => ({ r, n: fresh.filter((b) => b.rarity === r).length }))
    .filter((x) => x.n > 0);
  return (
    <Disclosure
      id="loot"
      private
      className="border-primary/40"
      icon={<Gift aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          {fill("{LootBox:many}")}{" "}<span className="font-normal text-muted-foreground">· Gestalt's suggestions</span>
          {fresh.length > 0 && <span className="ml-2 rounded-full bg-primary px-2 text-xs text-primary-foreground">{fresh.length} new</span>}
        </>
      }
      summary={isError ? "Couldn't read Gestalt's file." : fresh.length || kept.length ? rarityLine(fresh) + (kept.length ? ` · ${kept.length} kept` : "") : "No suggestions from Gestalt yet."}
      actions={
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void refetch().then((r) => {
              if (!voice || r.isError) return;
              const n = claims.data && r.data !== undefined ? lootView(readLoot(r.data, people, localToday()).boxes, claims.data, ctx, { inScope: (x) => names.has(x) }).fresh.length : fresh.length;
              const lines = extraLines();
              // The Skin's check lines talk to Gestalt ("Gestalt is thinking"), so a copy without one gets only the plain title.
              if (lines) toast(n ? lines.newLoot : lines.noNewLoot, { description: GESTALT_SET_UP ? checkLine(n, `${Date.now()}`) : undefined });
            })
          }
          disabled={isFetching}
        >
          <RefreshCw aria-hidden="true" className={cn("size-4", isFetching && "animate-spin")} />
          {fill("Check for {lootBox:many}")}
        </Button>
      }
    >
      {isError ? (
        <p className="mt-2 text-sm">Couldn't read Gestalt's file in your OneDrive. {GESTALT_SET_UP ? "Ask Gestalt to rewrite it, then check again." : "Check again in a moment."}</p>
      ) : fresh.length === 0 && kept.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {lines && GESTALT_SET_UP
            ? `${emptyLine(people.map((p) => p.name).join("|"))} ${lines.lootDrops}`
            : fill("No suggestions from Gestalt yet. If your organization has Gestalt, its insights and suggestions about {crawler:a} or the {party} drop here and on each {characterSheet}.")}
        </p>
      ) : (
        <>
          {counts.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{counts.map((c) => `${c.n} ${RARITY_STYLE[c.r].label}`).join(" · ")}</p>}
          {fresh.length > 0 && (
            <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {fresh.slice(0, 12).map((b) => (
                <FreshBox key={b.id} box={b} showNames />
              ))}
            </ul>
          )}
          {fresh.length > 12 && <p className="mt-2 text-xs text-muted-foreground">{fresh.length - 12} {fill("more on each {crawler}'s {characterSheet}.")}</p>}
          {kept.length > 0 && (
            <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={fill("Kept {lootBox:many} for the whole {party}")}>
              {kept.map((b) => (
                <KeptBox key={b.id} box={b} showNames />
              ))}
            </ul>
          )}
        </>
      )}
      {loot && loot.skipped > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {loot.skipped === 1 ? "1 box was" : `${loot.skipped} boxes were`} {fill("left out: about {crawler:many} who aren't in your {party}, or unreadable.")}
        </p>
      )}
      <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3" />
        Private to you. Never in downloads, emails or the handoff guide.
      </p>
    </Disclosure>
  );
}
