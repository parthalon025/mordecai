import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { APP_VERSION, RELEASES, formatVersion, lastSeenVersion, releasesSince, type Release } from "@/lib/versions";
import { todayIso } from "@/lib/development";
import { useAppStore } from "@/lib/store";
import { useSkin } from "@/components/strengths/skin-frame";
import { productName } from "@/lib/skin";

/**
 * "What's new" for returning managers. Opens once per version (after the
 * first-time walkthrough), and lists every release since the version they last
 * used, so someone who skipped a few updates catches up on all of them. Opens
 * any time from the footer, too.
 */
export function WhatsNew() {
  const skin = useSkin();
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
            Player's handbook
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
            {/* wording-ok: the Dungeon Skin's flourish; other Skins say it plainly */}
            {skin.flourishes ? "Back to the dungeon" : `Back to ${skin.product}`}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
