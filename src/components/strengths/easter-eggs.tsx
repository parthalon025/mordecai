import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Dices, Gift, HeartPulse, MessageCircleMore, Music, Sword, Wand2 } from "lucide-react";
import { useRoster } from "@/hooks/use-team-data";
import { Button } from "@/components/ui/button";
import { ACHIEVEMENTS, DICE_LINES, DOMAIN_CLASS, achieve, useFun } from "@/lib/fun";
import { fill } from "@/lib/skin";

const SHOW_MS = 5500;

function BannerItem({ id, kind, title, text, reward }: { id: number; kind: "achievement" | "quip"; title: string; text: string; reward?: string }) {
  const dismiss = useFun((s) => s.dismiss);
  useEffect(() => {
    const t = window.setTimeout(() => dismiss(id), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [id, dismiss]);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.2 }}
      className="w-80 max-w-[calc(100vw-2rem)] rounded-lg border-2 border-primary bg-zinc-950 p-3 font-mono text-zinc-50 shadow-[0_0_24px_-6px_var(--primary)]"
    >
      <p className="flex items-center gap-1.5 text-[0.7rem] tracking-[0.2em] text-primary uppercase">
        {kind === "achievement" ? <Gift aria-hidden="true" className="size-3.5" /> : <MessageCircleMore aria-hidden="true" className="size-3.5" />}
        {kind === "achievement" ? "New achievement!" : title}
      </p>
      {kind === "achievement" && <p className="mt-1 text-sm font-bold">{title}</p>}
      <p className="mt-0.5 text-xs text-zinc-300">{text}</p>
      {reward && <p className="mt-1.5 text-xs text-amber-300">Reward: {reward}</p>}
    </motion.li>
  );
}

/**
 * Achievement and game-guide banners, bottom-left. They never take clicks
 * (pointer-events: none) and disappear on their own, so they can't get in the
 * way of real work.
 */
export function FunBanners() {
  const banners = useFun((s) => s.banners);
  return (
    <ol aria-live="polite" aria-label="Achievements" className="pointer-events-none fixed bottom-4 left-4 z-50 flex flex-col gap-2" data-pdf-exclude>
      <AnimatePresence>
        {banners.map((b) => (
          <BannerItem key={b.id} {...b} />
        ))}
      </AnimatePresence>
    </ol>
  );
}

/** A d20 in the footer. Natural 20s and 1s are noted for posterity. */
export function D20() {
  const enabled = useFun((s) => s.enabled);
  const announce = useFun((s) => s.announce);
  const quip = useFun((s) => s.quip);
  const [roll, setRoll] = useState<number | null>(null);
  if (!enabled) return null;
  function onRoll() {
    const n = 1 + Math.floor(Math.random() * 20);
    setRoll(n);
    const seen = useFun.getState().seen;
    // First time it's an achievement; after that, just the announcement.
    if (n === 20) {
      if (seen.includes("nat-20")) announce(ACHIEVEMENTS["nat-20"]);
      else achieve("nat-20");
    } else if (n === 1) {
      if (seen.includes("nat-1")) announce(ACHIEVEMENTS["nat-1"]);
      else achieve("nat-1");
    } else {
      quip(DICE_LINES[n - 1], `You rolled ${n}`);
    }
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Button size="sm" variant="ghost" onClick={onRoll} aria-label="Roll a d20" title="Roll for initiative">
        <Dices aria-hidden="true" className="size-4" />
        d20
      </Button>
      <span aria-live="polite" className="min-w-[4.5rem] font-mono text-xs text-muted-foreground">
        {roll === null ? "" : roll === 20 ? "20! Crit!" : roll === 1 ? "1. Oof." : `Rolled ${roll}`}
      </span>
    </span>
  );
}

/** "Class: Wizard" chip for a crawler, from the domain they lead with. */
export function ClassChip({ domain }: { domain: string | undefined }) {
  const enabled = useFun((s) => s.enabled);
  const c = domain ? DOMAIN_CLASS[domain] : undefined;
  if (!enabled || !c) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/50 px-2 py-0.5 font-mono text-[0.7rem] tracking-wide text-primary uppercase"
      title={c.why}
    >
      {fill("{Class}")}: {c.cls}
      <span className="sr-only">. {c.why}</span>
    </span>
  );
}

/** A small flavor line, shown only with dungeon extras on. */
export function FunLine({ children, className, inline }: { children: string; className?: string; inline?: boolean }) {
  const enabled = useFun((s) => s.enabled);
  if (!enabled) return null;
  const cls = className ?? "font-mono text-xs text-muted-foreground";
  return inline ? <span className={cls}>{children}</span> : <p className={cls}>{children}</p>;
}

const CLASS_ICON: Record<string, typeof Wand2> = { Wizard: Wand2, Fighter: Sword, Bard: Music, Cleric: HeartPulse };

/**
 * Compact class tag shown next to a crawler's name everywhere (decorative:
 * hidden from screen readers so names read cleanly), from the domain they lead with.
 */
export function ClassTag({ domain, className }: { domain?: string; className?: string }) {
  const enabled = useFun((s) => s.enabled);
  const c = domain ? DOMAIN_CLASS[domain] : undefined;
  if (!enabled || !c) return null;
  const Icon = CLASS_ICON[c.cls] ?? Wand2;
  return (
    <span
      aria-hidden="true"
      title={`${c.cls}: ${c.why}`}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded border border-primary/40 px-1 font-mono text-[0.65rem] leading-4 tracking-wide text-primary uppercase ${className ?? ""}`}
    >
      <Icon className="size-3" />
      {c.cls}
    </span>
  );
}

/** "Ana + Ben" with each name's class tag. */
export function NamesWithClass({ names }: { names: string[] }) {
  const roster = useRoster();
  const domainOf = new Map((roster.data?.people ?? []).map((p) => [p.name, p.dominantDomains[0]]));
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {names.map((n, i) => (
        <span key={n} className="inline-flex items-center gap-1">
          {i > 0 && <span aria-hidden="true">+</span>}
          {i > 0 && <span className="sr-only">and</span>}
          <span>{n}</span>
          <ClassTag domain={domainOf.get(n)} />
        </span>
      ))}
    </span>
  );
}
