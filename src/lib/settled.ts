import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * The settled signal: `<html data-settled="true">` while nothing is in flight —
 * no query fetching, no mutation pending, no section holding (useSettledHold)
 * and no finite CSS animation or transition running (spinners and other
 * endless loops don't count). Anything else sets it to "false" at once.
 * The e2e harness waits on it (`settled(page)`); in the app, `whenSettled` reads it (Download PDF, deep links).
 */
const ATTR = "data-settled";
let holds = 0;
let kick: (() => void) | null = null;

/** Keeps the page unsettled while `active`, for work Query can't see (a section waiting to render). */
export function useSettledHold(active: boolean) {
  useEffect(() => {
    if (!active) return;
    holds++;
    kick?.();
    return () => {
      holds--;
      kick?.();
    };
  }, [active]);
}

/** Maintains the attribute. Mount once, under the QueryClientProvider. */
export function useSettledSignal() {
  const client = useQueryClient();
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let idleFrames = 0;
    const set = (v: boolean) => root.setAttribute(ATTR, String(v));
    const busy = () => holds > 0 || client.isFetching() > 0 || client.isMutating() > 0;
    const animating = () =>
      document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
    // Checked once a frame until idle for two frames in a row, so the render a finished query
    // triggers has committed first. Nothing runs while the page stays settled.
    const check = () => {
      frame = 0;
      if (busy()) {
        idleFrames = 0;
        return set(false);
      }
      idleFrames = animating() ? 0 : idleFrames + 1;
      if (idleFrames >= 2) return set(true);
      set(false);
      frame = requestAnimationFrame(check);
    };
    const schedule = () => {
      if (busy()) set(false);
      idleFrames = 0;
      if (!frame) frame = requestAnimationFrame(check);
    };
    const onAnimation = () => {
      set(false);
      schedule();
    };
    kick = schedule;
    const offQueries = client.getQueryCache().subscribe(schedule);
    const offMutations = client.getMutationCache().subscribe(schedule);
    document.addEventListener("transitionrun", onAnimation, true);
    document.addEventListener("animationstart", onAnimation, true);
    schedule();
    return () => {
      kick = null;
      offQueries();
      offMutations();
      document.removeEventListener("transitionrun", onAnimation, true);
      document.removeEventListener("animationstart", onAnimation, true);
      if (frame) cancelAnimationFrame(frame);
      root.removeAttribute(ATTR);
    };
  }, [client]);
}

/**
 * Resolves once the page is settled (`data-settled` is not "false"), or after `timeoutMs` so a page that never
 * settles still goes ahead. Work that reads the whole DOM, such as a PDF capture, waits on this first.
 */
export function whenSettled(timeoutMs = 5000): Promise<void> {
  const root = document.documentElement;
  if (root.getAttribute(ATTR) !== "false") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (root.getAttribute(ATTR) !== "false") done();
    });
    observer.observe(root, { attributes: true, attributeFilter: [ATTR] });
    const timer = setTimeout(done, timeoutMs);
  });
}
