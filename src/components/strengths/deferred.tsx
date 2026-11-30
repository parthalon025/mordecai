import { startTransition, useEffect, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettledHold } from "@/lib/settled";

/**
 * Just-in-time rendering: shows a placeholder first and renders the real
 * section right after the page's first paint (when the browser is idle), so
 * what's at the top of the page appears sooner. Sections still render within
 * a moment, so PDF exports and search see the full page.
 */
export function Deferred({ children, minHeight = 160, order = 0 }: { children: ReactNode; minHeight?: number; order?: number }) {
  const [ready, setReady] = useState(false);
  useSettledHold(!ready);
  useEffect(() => {
    let cancelled = false;
    const go = () => {
      if (!cancelled) startTransition(() => setReady(true));
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    // Stagger by order so several deferred sections don't all land in one frame.
    const delay = 16 * order;
    let idle: number | undefined;
    const t = window.setTimeout(() => {
      if (w.requestIdleCallback) idle = w.requestIdleCallback(go, { timeout: 300 });
      else go();
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
      if (idle !== undefined) w.cancelIdleCallback?.(idle);
    };
  }, [order]);
  if (ready) return <>{children}</>;
  return <Skeleton aria-hidden="true" className="w-full rounded-xl" style={{ minHeight }} />;
}
