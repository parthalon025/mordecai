import { toast } from "sonner";
import { Lock, Signpost } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDirectoryPerson } from "@/hooks/use-directory";
import { useNotes, useNotesChanges, usePlans, useSavePlan } from "@/hooks/use-team-data";
import { emptyPlan, formatDate } from "@/lib/development";
import { addDays, daysBetween, localToday } from "@/lib/day";
import { notesFor } from "@/lib/manager-notes";
import { CAMPAIGN_FIRST_CHECK_IN_DAYS, PATHS, PATH_NOTE, PATH_REFRESH_DAYS, campaign, campaignName, campaignQuest, isCampaignQuest, pathById, pathMoves, pathName, type PathId } from "@/lib/paths";
import { firstName, type Person } from "@/lib/roster";
import { achieve } from "@/lib/fun";
import { pathHints } from "@/lib/note-signals";
import { fill } from "@/lib/skin";

/** Scroll to a section on this page (the quest and the path point at each other). */
function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const SAVE_ERROR = "Couldn't save to OneDrive. Try again.";

/**
 * What a crawler wants next, the moves their strengths make natural on that
 * path, and a 90-day campaign that can become their quest. Private to the
 * manager: kept with the duel (1:1) notes, never in downloads, emails or the
 * handoff guide.
 */
export function PathCard({ person }: { person: Person }) {
  const first = firstName(person.name);
  const notes = useNotes();
  const plans = usePlans();
  const save = useSavePlan();
  const { path: setPath, logQuest } = useNotesChanges();
  const dir = useDirectoryPerson(person.name);
  const pn = notesFor(notes.data, person.name);
  const path = pathById(pn.path?.id);
  const today = localToday();
  const stale = !!pn.path && daysBetween(pn.path.date, today) >= PATH_REFRESH_DAYS;
  const mine = (plans.data ?? []).filter((x) => x.person === person.name);
  const active = mine.find((x) => x.goal.trim() && x.status !== "done");
  const moves = path ? pathMoves(person, path.id, 3) : [];
  const floors = path ? campaign(person, path.id) : [];

  function startCampaign() {
    if (!path || active) return;
    const q = campaignQuest(person, path.id);
    save.mutate(
      {
        ...emptyPlan(person.name),
        ...q,
        email: mine[0]?.email || dir?.mail || "",
        checkIn: addDays(today, CAMPAIGN_FIRST_CHECK_IN_DAYS),
        status: "not-started",
        updatedAt: new Date().toISOString(),
      },
      {
        onSuccess: () => {
          achieve("first-campaign");
          logQuest.mutate({ name: person.name, date: today, text: fill`{Campaign} started: ${q.goal}` });
          toast.success(fill("{Campaign} saved as their {quest}"), { description: `${person.name} · first check-in in ${CAMPAIGN_FIRST_CHECK_IN_DAYS} days` });
        },
        onError: () => toast.error(SAVE_ERROR),
      },
    );
  }

  return (
    <section aria-labelledby="path-heading" className="rounded-xl border bg-card p-4" data-pdf-exclude>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="path-heading" className="flex items-center gap-2 text-base font-semibold">
          <Signpost aria-hidden="true" className="size-4 text-primary" />
          {first}'s path <span className="font-normal text-muted-foreground">· what they want next</span>
        </h2>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="size-3" />
          Private to you
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="path-select" className="text-sm font-medium">
          Their path
        </label>
        <Select
          value={pn.path?.id ?? "unset"}
          disabled={notes.isPending || notes.isError || setPath.isPending}
          onValueChange={(v) =>
            setPath.mutate({ name: person.name, id: v === "unset" ? "" : (v as PathId), date: today }, { onError: () => toast.error(SAVE_ERROR) })
          }
        >
          <SelectTrigger id="path-select" size="sm" className="w-80 max-w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unset">Not discussed yet</SelectItem>
            {PATHS.map((x) => (
              <SelectItem key={x.id} value={x.id}>
                {pathName(x)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pn.path && (
          <span className="text-xs text-muted-foreground">
            Set {formatDate(pn.path.date, "MMM d, yyyy")}
            {stale ? " · worth revisiting" : ""}
          </span>
        )}
      </div>

      {!path ? (
        <div className="mt-3 space-y-2">
          {pathHints(pn).slice(0, 1).map((h) => (
            <p key={h.path} className="rounded-lg border border-dashed p-2.5 text-sm">
              <span className="font-semibold">{fill("From your {duel} notes:")}{" "}</span>
              {h.cues.map((c) => `"${c.cue}" (${formatDate(c.date, "MMM d")})`).join(", ")}. That may point to {pathName(pathById(h.path)!)}. A hint to ask
              about, not a conclusion.
            </p>
          ))}
          <p className="text-sm">
            Ask {first}: "Which kind of leadership do you want to grow next: deeper expertise, leading a group, or managing people?"
          </p>
          <ul className="grid gap-2 sm:grid-cols-2" aria-label={fill("{Path:many}")}>
            {PATHS.map((x) => (
              <li key={x.id} className="rounded-lg border p-2.5 text-sm">
                <span className="font-semibold">{pathName(x)}</span>
                <span className="block text-xs text-muted-foreground">{x.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <p className="text-sm">{path.detail}</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">Next moves</h3>
              <ul className="space-y-1.5 text-sm">
                {moves.map((m) => (
                  <li key={m.text}>
                    {m.text}
                    {m.because.length > 0 && <span className="block text-xs text-muted-foreground">Plays to their {m.because.join(" and ")}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">Ask {first}</h3>
              <ul className="space-y-1.5 text-sm">
                {path.reflect.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted-foreground">For reflection together, not a readiness checklist.</p>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">{`${campaignName()} · three floors`}</h3>
              {active ? (
                <span className="text-xs text-muted-foreground">
                  {isCampaignQuest(active.goal, active.approach) ? fill`This {campaign} is ${first}'s {quest}. ` : fill`${first} already has {quest:a}. Finish it first, or fold this into it. `}
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => jump("aim-heading")}>
                    {fill("Open their {quest}")}
                  </button>
                </span>
              ) : (
                <Button size="sm" variant="outline" disabled={save.isPending || plans.isPending || plans.isError} onClick={startCampaign}>
                  Use as {first}{fill("'s {quest}")}
                </Button>
              )}
            </div>
            <ol className="mt-2 grid gap-3 md:grid-cols-3">
              {floors.map((f) => (
                <li key={f.floor} className="rounded-lg border p-3">
                  <p className="font-mono text-xs tracking-[0.2em] text-primary uppercase">
                    Floor {f.floor} · {f.days}
                  </p>
                  <p className="font-semibold">{f.title}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
                    {f.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            {!active && <p className="mt-1 text-xs text-muted-foreground">Agree it with {first} {fill(`first: once saved, it's {quest:a} like any other, with a check-in in ${CAMPAIGN_FIRST_CHECK_IN_DAYS} days.`)}</p>}
          </div>
        </div>
      )}
      <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">
        {PATH_NOTE} Only you see this; it stays out of downloads, emails and the handoff guide.
      </p>
    </section>
  );
}
