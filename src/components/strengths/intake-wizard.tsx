import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Castle, Check, Compass, Flag, FolderLock, HeartHandshake, Lightbulb, ShieldCheck, Swords, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/strengths/primitives";
import { AddProfileButton, ProfileForm } from "@/components/strengths/profile-dialog";
import { EmailButton } from "@/components/strengths/share-actions";
import { useDirectoryPeople, useDirectoryTeam, useMe, useMyProfile, useSignOff } from "@/hooks/use-directory";
import { useRoster, useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { STAGES, type TeamStage } from "@/lib/coaching";
import { APP_VERSION } from "@/lib/versions";
import { todayIso } from "@/lib/development";
import { inviteEmailHtml } from "@/lib/email";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { expectationsFrame } from "@/lib/leadership";
import { circlesOfImpact } from "@/lib/company-model";
import { countWord } from "@/lib/text";

const STEPS = ["Welcome", "You", "Your party", "Party stage", "Ready"] as const;
const EMPTY_ROSTER = { people: [], pairingHistory: [] };

/* ---------- Step 1: intro ---------- */

function Welcome() {
  const frame = expectationsFrame();
  const circles = circlesOfImpact().map((c) => c.game);
  const items = [
    { icon: Castle, title: "See your party", text: "Every crawler's 34 themes on one screen, plus This week: what needs you now." },
    { icon: Compass, title: "Lead at every level", text: `Microsoft's leadership principles${frame ? ` and ${frame}` : ""}, read through each crawler's CliftonStrengths: who carries which practice, and what you add as their manager.` },
    { icon: Lightbulb, title: "Coach each crawler", text: `Duel prep (1:1), private notes, ${circles.length ? `${circles.length < 2 ? circles[0] : `${circles.slice(0, -1).join(", ")} and ${circles[circles.length - 1]}`} recognition (the ${countWord(circles.length)} circles of impact)` : "recognition"}, and a path for what they want next, with a 90-day campaign.` },
    { icon: Flag, title: "Form guilds", text: "Group crawlers by account, pod, project or org chart. Each guild gets every view the party has." },
    { icon: HeartHandshake, title: "Form alliances", text: "Pair people whose strengths complement each other, and track how those partnerships go." },
    { icon: Swords, title: "Use tactics and quests", text: "Coaching, feedback, decisions, change, care checks and growth goals with calendar check-ins." },
  ];
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-[0.25em] text-primary uppercase">Welcome, manager</p>
        <p className="text-2xl font-black tracking-wide uppercase">Turn strengths reports into a playbook</p>
        <p className="text-sm text-muted-foreground">
          Mordecai reads your party's Gallup CliftonStrengths reports and fuses them with Microsoft's leadership principles: create clarity, generate energy and deliver success{frame ? `, plus ${frame}` : ""}. You get concrete moves for duels (1:1s), battles (meetings), pairings and growth.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.title} className="flex gap-3 rounded-lg border bg-card p-3">
            <i.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <span>
              <span className="block font-semibold">{i.title}</span>
              <span className="block text-sm text-muted-foreground">{i.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-2 rounded-lg border border-dashed p-3 text-sm">
        <p className="flex gap-2">
          <FolderLock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          Everything is saved in your own OneDrive, in a folder called "Team Strengths Tracker". PDFs are read on your device and never uploaded.
        </p>
        <p className="flex gap-2">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          Add people only with their OK. Insights describe how someone tends to work, never their performance or potential.
        </p>
      </div>
    </div>
  );
}

/* ---------- Step 2: the manager's own profile ---------- */

function You({ onAdded }: { onAdded: () => void }) {
  const me = useMe();
  const roster = useRoster();
  const mine = useMyProfile(roster.data ?? EMPTY_ROSTER);
  if (!me.data || roster.isPending) return <Skeleton className="h-48 w-full" />;
  if (mine)
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
        <Avatar name={mine.name} size="lg" domain={mine.dominantDomains[0]} />
        <div>
          <p className="font-semibold">You're in the party, {me.data.givenName || mine.name.split(" ")[0]}.</p>
          <p className="text-sm text-muted-foreground">
            Leading with {mine.themes.slice(0, 3).map((t) => t.theme).join(", ")}. Every crawler page now shows how you and they work together.
          </p>
        </div>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Start with yourself. Your profile powers the "You and them" view on every crawler, showing where you'll click and where you might clash.
      </p>
      <ProfileForm defaultName={me.data.displayName} stay submitLabel="Add me" onDone={onAdded} />
    </div>
  );
}

/* ---------- Step 3: the party ---------- */

function YourParty() {
  const roster = useRoster();
  const { team, isPending, error, noTeam, me } = useDirectoryTeam();
  const resolved = useDirectoryPeople((roster.data?.people ?? []).map((p) => p.name));
  const signOff = useSignOff();
  const ids = new Set<string>();
  resolved.forEach((r) => {
    if (r?.status === "found") ids.add(r.person.id);
  });
  const names = new Set((roster.data?.people ?? []).map((p) => p.name.toLowerCase()));
  const members = (team?.members ?? []).filter((m) => m.id !== me?.id);
  const missing = members.filter((m) => !ids.has(m.id) && !names.has(m.displayName.toLowerCase()));
  const missingMail = missing.map((m) => m.mail).filter(Boolean);

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Add the people you manage. Import each person's Gallup PDF (All 34 gives the richest insights), or ask them to share it.
      </p>
      {isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : error || noTeam || members.length === 0 ? (
        <p className="rounded-lg border bg-card p-3 text-sm">
          No direct reports or crawlers were found for you in Entra ID. Add people by name below.
        </p>
      ) : (
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
            <p className="text-sm font-semibold">
              {team?.source === "reports" ? "Your direct reports" : `${team?.ownerName}'s party`}{" "}
              <span className="font-normal text-muted-foreground">
                · {members.length - missing.length} of {members.length} in the party
              </span>
            </p>
            {missingMail.length > 0 && (
              <EmailButton
                size="sm"
                label={`Ask ${missingMail.length} to share`}
                draft={{
                  title: "Ask your party to share their strengths",
                  description: `${missingMail.length} ${missingMail.length === 1 ? "person" : "people"} · sent from your Outlook`,
                  defaultTo: missingMail.join("; "),
                  defaultSubject: "Please share your CliftonStrengths results",
                  // wording-ok: email to other people
                  defaultNote: `Hi all,\n\nI'm building a picture of our team's strengths so we can pair people up and plan development around what each of us does best. Could you share your CliftonStrengths report (the All 34 if you have it)?\n\n${signOff}`,
                  buildHtml: (note) => inviteEmailHtml(note),
                }}
              />
            )}
          </div>
          <ul className="max-h-64 divide-y overflow-y-auto">
            {members.map((m) => {
              const inParty = !missing.includes(m);
              return (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={m.displayName} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{m.displayName}</span>
                    {m.jobTitle && <span className="block truncate text-xs text-muted-foreground">{m.jobTitle}</span>}
                  </span>
                  {inParty ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-green-800 dark:text-green-300">
                      <Check aria-hidden="true" className="size-3.5" />
                      In the party
                    </span>
                  ) : (
                    <AddProfileButton defaultName={m.displayName} label="Add" size="sm" variant="ghost" ariaLabel={`Add ${m.displayName}`} />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <AddProfileButton label="Add someone else" size="sm" />
        <span className="text-xs text-muted-foreground">{roster.data?.people.length ?? 0} in the party so far</span>
      </div>
    </div>
  );
}

/* ---------- Step 4: party stage ---------- */

function StagePicker({ value, onChange }: { value: TeamStage | ""; onChange: (v: TeamStage) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm">Where is your party right now? Insights and duel (1:1) prompts adjust to the stage. You can change this any time.</p>
      <RadioGroup value={value} onValueChange={(v) => onChange(v as TeamStage)} className="grid gap-2 sm:grid-cols-2" aria-label="Party stage">
        {STAGES.map((s) => (
          <Label
            key={s.id}
            htmlFor={`stage-${s.id}`}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 font-normal hover:bg-muted",
              value === s.id && "border-primary ring-1 ring-primary",
            )}
          >
            <RadioGroupItem id={`stage-${s.id}`} value={s.id} className="mt-0.5" />
            <span>
              <span className="block font-semibold">{s.label}</span>
              <span className="block text-sm text-muted-foreground">{s.leader}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}

/* ---------- Step 5: ready ---------- */

function Ready({ stage }: { stage: TeamStage | "" }) {
  const roster = useRoster();
  const n = roster.data?.people.length ?? 0;
  const next = [
    { icon: Users, text: "Party: this week, leadership practices, insights with Align · Act · Adapt, and the stat sheet." },
    { icon: UserRound, text: "Open any crawler for how they lead, their path, duel prep (1:1), report insights and a quest." },
    { icon: HeartHandshake, text: "Alliances: form complementary pairs and track them." },
    { icon: Compass, text: "Use How it works in the header to see this tour again, and the Player's handbook in the footer for every term." },
  ];
  return (
    <div className="space-y-4">
      <p className="text-2xl font-black tracking-wide uppercase">Your party is ready</p>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border bg-card p-3">
          <dt className="text-xs text-muted-foreground">Crawlers</dt>
          <dd className="text-3xl font-black tabular-nums">{n}</dd>
        </div>
        <div className="rounded-lg border bg-card p-3">
          <dt className="text-xs text-muted-foreground">Party stage</dt>
          <dd className="text-xl font-bold">{STAGES.find((s) => s.id === stage)?.label ?? "Not set"}</dd>
        </div>
      </dl>
      <ul className="space-y-2 text-sm">
        {next.map((x) => (
          <li key={x.text} className="flex gap-2">
            <x.icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            {x.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Wizard ---------- */

export function IntakeWizard() {
  const open = useAppStore((s) => s.introOpen);
  const seen = useAppStore((s) => s.introSeen);
  const setOpen = useAppStore((s) => s.setIntroOpen);
  const settings = useTeamSettings();
  const save = useSaveTeamSettings();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [stage, setStage] = useState<TeamStage | "">("");

  // First visit: open automatically once settings show the walkthrough hasn't been done.
  useEffect(() => {
    if (!seen && settings.isSuccess && !settings.data.introCompleted) {
      setStep(0);
      setOpen(true);
    }
  }, [seen, settings.isSuccess, settings.data, setOpen]);

  // Every open starts from the welcome step with the saved stage.
  useEffect(() => {
    if (open) {
      setStep(0);
      setStage(settings.data?.stage ?? "");
    }
  }, [open, settings.data?.stage]);

  function close(finished: boolean) {
    setOpen(false);
    // Finishing the walkthrough also covers this release's "What's new".
    const patch = { introCompleted: settings.data?.introCompleted || todayIso(), seenVersion: APP_VERSION, ...(stage ? { stage } : {}) };
    save.mutate(patch, { onError: () => toast.error("Couldn't save your setup to OneDrive.") });
    if (finished) {
      toast.success("Party assembled", { description: "Your strengths playbook is ready." });
      navigate("/");
    }
  }

  const last = step === STEPS.length - 1;
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close(false))}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {step === 0 ? "Welcome to Mordecai" : STEPS[step]}
          </DialogTitle>
          <DialogDescription>
            Step {step + 1} of {STEPS.length}
          </DialogDescription>
          <ol className="mt-1 flex gap-1.5" aria-label="Walkthrough progress">
            {STEPS.map((s, i) => (
              <li key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} aria-current={i === step ? "step" : undefined}>
                <span className="sr-only">
                  {s}
                  {i < step ? " (done)" : i === step ? " (current)" : ""}
                </span>
              </li>
            ))}
          </ol>
        </DialogHeader>

        <div className="min-h-[18rem]">
          {step === 0 && <Welcome />}
          {step === 1 && <You onAdded={() => setStep(2)} />}
          {step === 2 && <YourParty />}
          {step === 3 && <StagePicker value={stage} onChange={setStage} />}
          {step === 4 && <Ready stage={stage} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            {settings.data?.introCompleted ? "Close" : "Skip the walkthrough"}
          </Button>
          <div className="flex gap-2">
            {step > 0 && (
              <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                Back
              </Button>
            )}
            {last ? (
              <Button type="button" onClick={() => close(true)}>
                Enter the dungeon
                <Swords aria-hidden="true" className="size-4" />
              </Button>
            ) : (
              <Button type="button" onClick={() => setStep((s) => s + 1)}>
                {step === 0 ? "Get started" : step === 1 ? "Next: your party" : "Next"}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
