import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, CircleArrowUp, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { APP_VERSION, RELEASES, formatVersion, lastSeenVersion, releasesSince, type Release } from "@/lib/versions";
import { CHECK_EVERY_MS, browserPorts, browserStorage, dismissVersion, dismissedVersion, latestVersion, newerRelease } from "@/lib/update-check";
import { todayIso } from "@/lib/development";
import { useAppStore } from "@/lib/store";
import { usePresenting } from "@/lib/presenting";
import { safeUrl } from "@/lib/safe-url";
import { useSkin } from "@/components/strengths/skin-frame";
import { useExtraLines } from "@/lib/fun";
import { fill, productName } from "@/lib/skin";

/**
 * The line at the top of every page when a newer version is out (src/lib/update-check.ts). The app can't tell who
 * published it, so the line speaks to everyone and points to whoever set it up. Never on a shared screen (hidden in
 * Presenting mode); dismissed, it stays away until the next version. Nothing shows while GitHub can't be reached.
 */
export function UpdateNotice() {
  const presenting = usePresenting((s) => s.on);
  const latest = useQuery({
    queryKey: ["latest-release"],
    queryFn: () => latestVersion(browserPorts()),
    // The check keeps its own once-a-day record and never fails, so nothing here retries or refetches early.
    staleTime: CHECK_EVERY_MS,
    retry: false,
  });
  const [dismissed, setDismissed] = useState(() => dismissedVersion(browserStorage()));
  const release = newerRelease(latest.data ?? null, APP_VERSION, dismissed);
  const notes = release ? safeUrl(release.notesUrl) : undefined;
  const product = productName();
  return (
    // An empty live region from the first render, so the line is announced when it appears.
    <div role="status" aria-live="polite">
      {release && !presenting && (
        <div className="relative z-10 flex items-center gap-2 border-b bg-muted px-4 py-1.5 text-xs lg:px-6" data-pdf-exclude>
          <CircleArrowUp aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <p className="min-w-0 flex-1">
            {product} {formatVersion(release.version)} is out. Whoever set up {product} for your organization can update it with the{" "}
            {/* wording-ok: the name of the icon the installer puts on their computer (scripts/install/), the same in every Skin */}
            <span className="font-semibold">Update Mordecai</span> icon on their computer.{" "}
            {notes && (
              <a
                href={notes}
                target="_blank"
                rel="noreferrer noopener"
                className="font-medium underline underline-offset-2 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                Release notes<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </p>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Dismiss the notice about ${formatVersion(release.version)}`}
            title="Dismiss"
            onClick={() => {
              dismissVersion(browserStorage(), release.version);
              setDismissed(release.version);
            }}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * "What's new" for returning managers. Opens once per version (after the
 * first-time walkthrough), and lists every release since the version they last
 * used, so someone who skipped a few updates catches up on all of them. Opens
 * any time from the footer, too.
 */
export function WhatsNew() {
  const skin = useSkin();
  const lines = useExtraLines();
  const open = useAppStore((s) => s.whatsNewOpen);
  const setOpen = useAppStore((s) => s.setWhatsNewOpen);
  const introOpen = useAppStore((s) => s.introOpen);
  const settings = useTeamSettings();
  const save = useSaveTeamSettings();
  const navigate = useNavigate();

  // A returning manager with nothing saved used a copy from before What's new existed.
  const seen = settings.isSuccess ? lastSeenVersion(settings.data) || "1.1.0" : APP_VERSION;
  const due = settings.isSuccess && !!settings.data.introCompleted && seen !== APP_VERSION;
  const missed = due ? releasesSince(seen) : [];
  const shown: Release[] = missed.length ? missed : RELEASES.slice(0, 1);
  useEffect(() => {
    if (due && !introOpen) setOpen(true);
  }, [due, introOpen, setOpen]);

  function close() {
    setOpen(false);
    if (due) {
      save.mutate(
        { seenVersion: APP_VERSION, updatedFrom: seen, updatedOn: todayIso() },
        { onError: () => toast.error("Couldn't save to OneDrive. This may show again.") },
      );
    }
  }

  const description =
    shown.length > 1
      ? `You're on ${formatVersion(APP_VERSION)}. Here's everything since ${formatVersion(seen)}, the version you last used.`
      : shown[0]!.summary;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">New floor unlocked · {formatVersion(APP_VERSION)}</p>
          <DialogTitle className="text-2xl font-black tracking-wide uppercase">What's new in {productName()}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          {shown.map((r) => (
            <section key={r.version} aria-labelledby={`release-${r.version}`} className="space-y-2">
              <div>
                <h3 id={`release-${r.version}`} className="flex flex-wrap items-baseline gap-2 font-semibold">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs text-primary">{formatVersion(r.version)}</span>
                  {r.name}
                </h3>
                {shown.length > 1 && <p className="text-sm text-muted-foreground">{r.summary}</p>}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {r.items.map((w) => (
                  <li key={w.title}>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate(w.to);
                      }}
                      className="flex h-full w-full flex-col gap-1 rounded-lg border bg-card p-3 text-left hover:border-primary/60 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
                        {w.title}
                      </span>
                      <span className="text-sm text-muted-foreground">{w.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Every version is listed in the{" "}
          <button
            type="button"
            className="underline underline-offset-2 hover:text-foreground"
            onClick={() => {
              close();
              navigate("/handbook#versions");
            }}
          >
            {fill("{handbook}")}
          </button>
          .
        </p>
        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              close();
              useAppStore.getState().setIntroOpen(true);
            }}
          >
            Replay How it works
          </Button>
          <Button onClick={close}>
            {lines?.back ?? `Back to ${skin.product}`}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
