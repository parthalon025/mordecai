import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useDisclosure } from "@/lib/disclosure";
import { whenSettled } from "@/lib/settled";

/**
 * Deep links: going to one section of a page. Every way there goes through this module: a link with a
 * section after the `#` to another page or the same one (the app shell's `useDeepLinks`), and an in-page
 * link that stays off the address bar (`revealSection`). Going to a section waits for it to exist, opens
 * it if it's collapsible (remembered, as opening it by hand is, but never starting Focus mode), waits for
 * the page to settle so the sections above it have drawn, scrolls it under the sticky bars (each section's
 * scroll margin allows for them) and moves keyboard focus to it, so a screen reader announces it and Tab
 * continues inside it. A section that never appears leaves the page where it is, in silence.
 */

/** How long a deep link waits for its section to appear and the page to settle. Any input from the Manager stops it sooner. */
export const DEEP_LINK_WAIT_MS = 10_000;

export type Where = { pathname: string; search: string; hash: string };

/**
 * Where a navigation lands. `top`: a new page without a section starts at the top. `same`: a change of query
 * only (a tab switch) keeps the place. `section`: the section named after the `#`; `top` says the page is new
 * (or the first), so it starts at the top while the section loads, and stays there if it never comes.
 */
export type Landing = { to: "top" } | { to: "same" } | { to: "section"; id: string; top: boolean };

/** The landing rule, pure: given the previous location (null for the first) and the new one. */
export function landing(prev: Where | null, next: Where): Landing {
  const top = !prev || prev.pathname !== next.pathname;
  const id = sectionId(next.hash);
  if (id) return { to: "section", id, top };
  return top ? { to: "top" } : { to: "same" };
}

/** The section id after the `#`, decoded (a name with accents or spaces), or null for none. */
function sectionId(hash: string): string | null {
  const raw = hash.replace(/^#/, "");
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

let stopWaiting: (() => void) | null = null;

/** Stops a deep link still waiting for its section, if there is one. */
function stopGoing() {
  stopWaiting?.();
}

/** Go to the section with this id: wait for it, open it, let the page settle, scroll to it and focus it. */
export function revealSection(id: string) {
  stopGoing();
  let done = false;
  const cleanups: (() => void)[] = [];
  const stop = () => {
    if (done) return;
    done = true;
    for (const c of cleanups) c();
    if (stopWaiting === stop) stopWaiting = null;
  };
  stopWaiting = stop;
  const started = performance.now();
  const left = () => Math.max(0, DEEP_LINK_WAIT_MS - (performance.now() - started));
  // The time limit gives up on a section that never appears; once it has, a page still busy at the limit lands anyway.
  let found = false;
  const timer = window.setTimeout(() => {
    if (!found) stop();
  }, DEEP_LINK_WAIT_MS);
  cleanups.push(() => window.clearTimeout(timer));
  // Input from the Manager ends the wait. Clicks and taps arrive as clicks, typing as focus moving (Tab) or input,
  // and scrolling by wheel, touch or keys as the page moving from where the link left it (the app's own scroll
  // to the top of a new page happened just before, so it doesn't count).
  const startY = window.scrollY;
  const onScroll = () => {
    if (Math.abs(window.scrollY - startY) > 1) stop();
  };
  const listen = { capture: true, passive: true } as const;
  window.addEventListener("wheel", stop, listen);
  window.addEventListener("click", stop, listen);
  window.addEventListener("focusin", stop, listen);
  window.addEventListener("input", stop, listen);
  window.addEventListener("scroll", onScroll, listen);
  cleanups.push(() => {
    window.removeEventListener("wheel", stop, listen);
    window.removeEventListener("click", stop, listen);
    window.removeEventListener("focusin", stop, listen);
    window.removeEventListener("input", stop, listen);
    window.removeEventListener("scroll", onScroll, listen);
  });
  void (async () => {
    const el = await appeared(id, cleanups);
    if (done || !el) return;
    found = true;
    if (el.hasAttribute("data-disclosure")) useDisclosure.getState().set(id, true);
    // Two frames, so the settled signal has seen the page's new work (queries, deferred sections, the page fade).
    await frames(2);
    if (done) return;
    await whenSettled(left());
    if (done) return;
    const target = document.getElementById(id);
    if (!target) return stop();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    // Focusable by script, not a Tab stop; the focus ring shows only for keyboard use (index.css).
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.setAttribute("data-deep-link-target", "");
    target.focus({ preventScroll: true });
    stop();
  })();
}

/** Resolves with the element once it exists, or null when the wait is stopped. */
function appeared(id: string, cleanups: (() => void)[]): Promise<HTMLElement | null> {
  const now = document.getElementById(id);
  if (now) return Promise.resolve(now);
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      const el = document.getElementById(id);
      if (!el) return;
      observer.disconnect();
      resolve(el);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["id"] });
    cleanups.push(() => {
      observer.disconnect();
      resolve(null);
    });
  });
}

function frames(n: number): Promise<void> {
  return new Promise((resolve) => {
    const next = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => next(k - 1)));
    next(n);
  });
}

/**
 * Mounted once by the app shell: applies the landing rule to every navigation. A new page starts at the top,
 * a tab switch keeps its place, and a location with a `#` goes to its section (Back and Forward included,
 * and the same link followed again). Navigating again stops a deep link still waiting.
 */
export function useDeepLinks() {
  const location = useLocation();
  const prev = useRef<Where | null>(null);
  useEffect(() => {
    const where = landing(prev.current, location);
    prev.current = { pathname: location.pathname, search: location.search, hash: location.hash };
    if (where.to === "same") return stopGoing();
    if (where.to === "top" || where.top) window.scrollTo({ top: 0 });
    if (where.to === "section") revealSection(where.id);
    else stopGoing();
  }, [location]);
  useEffect(() => stopGoing, []);
}
