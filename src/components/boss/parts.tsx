import { useEffect, useState } from "react";
import { Clock3, FastForward, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DomainDot } from "@/components/strengths/primitives";
import { qrMatrix } from "@/lib/barcode-scan";
import { DOMAIN_THEMES, THEME_DOMAIN, type Domain } from "@/lib/roster";
import { themeLine } from "@/lib/boss-content";
import { APPROACH_IDS, type ApproachId, type ApproachOption } from "@/lib/boss-types";
import { cn } from "@/lib/utils";

/** A QR code for the vote link, drawn in the app (no image service). */
export function QrCode({ text, label, size = 168 }: { text: string; label: string; size?: number }) {
  const [rows, setRows] = useState<boolean[][] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    qrMatrix(text)
      .then((m) => live && setRows(m))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [text]);
  if (failed) return null;
  if (!rows) return <div style={{ width: size, height: size }} className="animate-pulse rounded-md bg-muted" aria-hidden="true" />;
  const n = rows.length + 8;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n} ${n}`} width={size} height={size} className="rounded-md" shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      {rows.map((r, y) => r.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x + 4} y={y + 4} width={1} height={1} fill="#000" /> : null)))}
    </svg>
  );
}

function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * A step clock the manager can extend or skip. The visible time ticks every
 * second; screen readers hear only the minute marks and the end.
 */
export function StepClock({ startedAt, seconds, label, onExtend, onSkip }: { startedAt: string; seconds: number; label: string; onExtend: () => void; onSkip?: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const started = Date.parse(startedAt) || now;
  const left = seconds - (now - started) / 1000;
  const done = left <= 0;
  const announce = done ? `${label}: time's up.` : `${label}: ${Math.ceil(left / 60)} minute${Math.ceil(left / 60) === 1 ? "" : "s"} left.`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-lg font-bold tabular-nums", done && "border-primary text-primary")} aria-hidden="true">
        <Clock3 className="size-4" />
        {done ? "0:00" : fmt(left)}
      </span>
      <span className="sr-only" role="timer" aria-live="polite" aria-atomic="true">
        {announce}
      </span>
      <Button size="sm" variant="outline" onClick={onExtend}>
        <Plus aria-hidden="true" className="size-4" />1 min
      </Button>
      {onSkip && (
        <Button size="sm" variant="ghost" onClick={onSkip}>
          <FastForward aria-hidden="true" className="size-4" />
          Skip
        </Button>
      )}
    </div>
  );
}

/** All 34 themes grouped by domain, in this session's group order, alphabetical within each group. */
export function ThemeBoard({ order, compact = false }: { order: Domain[]; compact?: boolean }) {
  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2 2xl:grid-cols-4")}>
      {order.map((d) => (
        <section key={d} aria-labelledby={`board-${d.replace(/\s/g, "-")}`} className="rounded-lg border p-3">
          <h3 id={`board-${d.replace(/\s/g, "-")}`} className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <DomainDot domain={d} />
            {d}
          </h3>
          <ul className="space-y-1">
            {[...DOMAIN_THEMES[d]].sort((a, b) => a.localeCompare(b)).map((t) => (
              <li key={t} className="text-sm leading-snug">
                <span className="font-semibold">{t}</span>
                {!compact && <span className="text-muted-foreground"> · {themeLine(t)}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Approach options as voters see them: relabeled A–D in this session's order, domains hidden. */
export function ApproachBoard({ options, order }: { options: ApproachOption[]; order: ApproachId[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2">
      {order.map((id, i) => {
        const o = options.find((x) => x.id === id);
        if (!o) return null;
        return (
          <li key={id} className="flex gap-3 rounded-lg border p-3 text-sm">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted font-mono font-bold">{APPROACH_IDS[i]}</span>
            <span>{o.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ThemeChip({ theme, className }: { theme: string; className?: string }) {
  const d = THEME_DOMAIN[theme];
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {d && <DomainDot domain={d} />}
      {theme}
    </span>
  );
}

export function pct(x: number | null | undefined, digits = 0): string {
  return x === null || x === undefined ? "—" : `${(x * 100).toFixed(digits)}%`;
}
