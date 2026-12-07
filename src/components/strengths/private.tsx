import type { ReactNode } from "react";
import { EyeOff, MonitorUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";
import { HIDDEN_WHILE_PRESENTING, usePresenting } from "@/lib/presenting";
import { cn } from "@/lib/utils";
import { w } from "@/lib/boss-words";
import { fill } from "@/lib/skin";

/**
 * The one shared way to mark something private. While Presenting mode is on,
 * the content isn't rendered at all (so it can't be read off a shared screen
 * or by a screen reader); a placeholder names what's hidden.
 */
export function Private({ label, children, className, compact = false }: { label: string; children: ReactNode; className?: string; compact?: boolean }) {
  const on = usePresenting((s) => s.on);
  if (!on) return <>{children}</>;
  return <HiddenPlaceholder label={label} className={className} compact={compact} />;
}

export function HiddenPlaceholder({ label, className, compact = false }: { label: string; className?: string; compact?: boolean }) {
  return (
    <div
      data-private-placeholder=""
      className={cn(
        "flex items-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground",
        compact ? "px-3 py-2" : "p-4",
        className,
      )}
    >
      <EyeOff aria-hidden="true" className="size-4 shrink-0" />
      <span>
        <span className="font-medium text-foreground">{label}</span>: {HIDDEN_WHILE_PRESENTING.toLowerCase()}.
      </span>
    </div>
  );
}

/** True while presenting, for sections that hide only part of themselves. */
export function usePresentingOn(): boolean {
  return usePresenting((s) => s.on);
}

/** Top-bar switch. A toggle button, so its state is announced as pressed or not. */
export function PresentingToggle() {
  const on = usePresenting((s) => s.on);
  const reason = usePresenting((s) => s.reason);
  const set = usePresenting((s) => s.set);
  const confirm = useConfirm();
  const toggle = async () => {
    if (!on) return set(true);
    const ok = await confirm({
      title: "Turn off Presenting mode?",
      description:
        reason === "session"
          ? fill("{BossRoom:a} is live. Private sections, like names next to answers and {Matchup}, will show on your screen.")
          : fill("Private sections, like {duel:plain} notes and {lootBox:many}, will show on your screen."),
      confirmLabel: "Show private sections",
      cancelLabel: "Keep presenting",
    });
    if (ok) set(false);
  };
  return (
    <Button
      variant={on ? "default" : "ghost"}
      size="icon-sm"
      aria-pressed={on}
      aria-label="Presenting"
      onClick={() => void toggle()}
      title={on ? "Presenting: private sections are hidden. Select to show them again." : "Presenting: hide private sections while you share your screen."}
    >
      <MonitorUp aria-hidden="true" className="size-4" />
    </Button>
  );
}

/** The banner under the top bar while presenting. */
export function PresentingBanner() {
  const on = usePresenting((s) => s.on);
  const reason = usePresenting((s) => s.reason);
  return (
    <div role="status" aria-live="polite" className="contents">
      {on && (
        <p className="flex items-center justify-center gap-2 border-b border-primary/40 bg-primary/15 px-4 py-1.5 text-center text-xs font-medium">
          <MonitorUp aria-hidden="true" className="size-3.5 text-primary" />
          {reason === "session"
            ? `Presenting mode is on for this ${w("bossRoom")}. Private sections are hidden.`
            : "Presenting mode is on. Private sections are hidden while you share your screen."}
        </p>
      )}
    </div>
  );
}
