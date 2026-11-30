import { openSessionCount, sessionLinkLabel } from "@/lib/boss-session-view";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, DoorOpen, Loader2, Play, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { Disclosure } from "@/components/strengths/disclosure";
import { useBossChanges, useBossRooms, useBossSessions, useBossSettings } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { useRoster } from "@/hooks/use-team-data";
import { VoteSourceSetup } from "@/components/boss/setup";
import { RoomLibrary } from "@/components/boss/library";
import { BestiaryPanel } from "@/components/boss/bestiary";
import { GapPanel } from "@/components/boss/gaps";
import { ExportsPanel } from "@/components/boss/exports";
import { ClearFormDialog } from "@/components/boss/why-text";
import { PartyThinkingMap } from "@/components/boss/thinking-map";
import { CATEGORY_IDS, CATEGORY_LABEL, ROLE_IDS, ROLE_LABEL, STARTER_ROOMS } from "@/lib/boss-content";
import { newSession, raidStartCheck } from "@/lib/boss-session";
import { fetchRaidTrees } from "@/lib/raid-store";
import { useQuery } from "@tanstack/react-query";
import { latestResponseNumber, FormsError } from "@/lib/boss-forms";
import { excelRowCount, SourceError } from "@/lib/boss-sources";
import { todayIso, formatDate } from "@/lib/development";
import type { RoleId, Session } from "@/lib/boss-types";

const STATUS_LABEL: Record<Session["status"], string> = {
  draft: "Not started",
  panel: "Panel voting",
  read: "Reading",
  vote1: "Vote 1 open",
  roundrobin: "Round robin",
  discussion: "Discussion",
  vote2: "Vote 2 open",
  revealed: "Revealed",
  raid: "Raid",
  merge: "Merge",
  review: "Review",
  closed: "Closed",
};

export const NOT_FOR_REVIEW = "Boss Rooms is a development tool. Its data is not for performance reviews, hiring, promotion or pay.";

function StartSession() {
  const navigate = useNavigate();
  const { rooms } = useBossRooms();
  const sessions = useBossSessions();
  const { boss } = useBossSettings();
  const changes = useBossChanges();
  const roster = useRoster();
  const { guild } = useScope();
  const [roomKey, setRoomKey] = useState("");
  const [wholeParty, setWholeParty] = useState(false);
  const [want, setWant] = useState(true);
  const [approach, setApproach] = useState(true);
  const [managerVotes, setManagerVotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = rooms.filter((r) => !r.archived);
  const pack = boss.role ? live.filter((r) => r.role === boss.role || r.source !== "starter") : live;
  const room = live.find((r) => r.key === roomKey) ?? pack[0];
  const people = roster.data?.people ?? [];
  const useGuild = guild && !wholeParty;
  const members = useGuild ? guild.members : people.map((p) => p.name);
  const isRaid = room?.type === "raid";
  const trees = useQuery({ queryKey: ["raid-trees", room?.key ?? ""], queryFn: () => fetchRaidTrees(room!.key), enabled: isRaid });
  const raidCheck = isRaid && trees.data ? raidStartCheck(trees.data) : null;
  const raidProblems = raidCheck?.problems ?? [];
  const raidBlocked = isRaid && !raidCheck?.tree;

  const start = async () => {
    if (!room || !boss.source) return;
    setBusy(true);
    try {
      const prior = Math.max(0, ...(sessions.data ?? []).filter((x) => x.source === boss.source!.kind).map((x) => x.cursor));
      let cursor = prior;
      if (boss.source.kind === "forms") cursor = await latestResponseNumber(boss.source.formId, Math.max(prior, boss.source.calibratedRef));
      else if (boss.source.kind === "excel") cursor = await excelRowCount(boss.source);
      else cursor = 0;
      const s = newSession({
        room,
        group: { key: useGuild ? guild!.key : "", name: useGuild ? guild!.name : "Party", members },
        settings: { wantToLead: want, approachRound: approach, managerVotes, excludeManager: true },
        cursor,
        sessionCount: (sessions.data ?? []).length,
        source: boss.source.kind,
        today: todayIso(),
        tree: raidCheck?.tree ?? null,
      });
      await changes.session.mutateAsync(s);
      navigate(`/boss/${s.id}`);
    } catch (e) {
      toast.error(e instanceof FormsError || e instanceof SourceError ? e.message : "Couldn't start the session. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const byCategory = CATEGORY_IDS.map((c) => ({ c, rooms: pack.filter((r) => r.category === c) })).filter((g) => g.rooms.length);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="boss-room">Boss Room</Label>
          <NativeSelect id="boss-room" value={room?.key ?? ""} onChange={(e) => setRoomKey(e.target.value)} className="w-full">
            {byCategory.map((g) => (
              <NativeSelectOptGroup key={g.c} label={CATEGORY_LABEL[g.c]}>
                {g.rooms.map((r) => (
                  <NativeSelectOption key={r.key} value={r.key}>
                    {r.title}
                    {r.type === "raid" ? " (Raid)" : ""}
                    {r.source !== "starter" ? " (yours)" : ""}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
          {boss.role && <p className="text-xs text-muted-foreground">Showing the {ROLE_LABEL[boss.role]} pack and your own rooms.</p>}
        </div>
        <div className="space-y-2 text-sm">
          <p>
            <span className="font-medium">Who plays: </span>
            {useGuild ? `${guild!.name} (${members.length})` : `the whole Party (${members.length})`}
          </p>
          {guild && (
            <label className="flex items-center gap-2">
              <Switch checked={wholeParty} onCheckedChange={setWholeParty} aria-label="Run it for the whole Party instead" />
              Run it for the whole Party instead
            </label>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <Switch checked={want} onCheckedChange={setWant} /> Ask "Want to lead this?"
        </label>
        <label className="flex items-center gap-2">
          <Switch checked={approach} onCheckedChange={setApproach} /> Approach round
        </label>
        <label className="flex items-center gap-2">
          <Switch checked={managerVotes} onCheckedChange={setManagerVotes} /> I'll vote too (flagged and left out of the numbers)
        </label>
      </div>
      {isRaid && trees.isPending && <p className="text-sm text-muted-foreground">Checking the Raid tree…</p>}
      {isRaid && trees.isError && <p className="text-sm text-amber-300">The Raid tree could not be read. Try again in a moment.</p>}
      {raidProblems.length > 0 && (
        <ul aria-label="Before this Raid can run" className="list-disc pl-5 text-sm text-amber-300">
          {raidProblems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <Button onClick={() => void start()} disabled={!room || !boss.source || busy || members.length === 0 || raidBlocked}>
        {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Play aria-hidden="true" className="size-4" />}
        Set up the session
      </Button>
      {!boss.source && <p className="text-xs text-muted-foreground">Link a vote source first.</p>}
    </div>
  );
}

function SessionList() {
  const sessions = useBossSessions();
  const list = sessions.data ?? [];
  if (!list.length) return <p className="text-sm text-muted-foreground">No sessions yet. Your first one shows here.</p>;
  return (
    <ul className="divide-y">
      {[...list]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 12)
        .map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <span className="font-medium">{s.room.title}</span>
            <span className="text-muted-foreground">
              {formatDate(s.date, "MMM d")} · {s.group.name} · {STATUS_LABEL[s.status]}
            </span>
            <Button asChild size="sm" variant="ghost" className="ml-auto">
              <Link to={`/boss/${s.id}`}>{sessionLinkLabel(s)}</Link>
            </Button>
          </li>
        ))}
    </ul>
  );
}

/** First-time question: which starter pack fits this Party. */
function RolePicker() {
  const { save } = useBossSettings();
  const [busy, setBusy] = useState(false);
  const pick = async (role: RoleId | "") => {
    setBusy(true);
    try {
      await save({ role, rolePicked: true });
      toast.success(role ? `${ROLE_LABEL[role]} pack ready: ${STARTER_ROOMS.filter((r) => r.role === role).length} starter rooms.` : "Showing every starter pack.");
    } catch {
      toast.error("Couldn't save to OneDrive. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="role-pick" className="rounded-xl border border-primary/50 bg-primary/5 p-4">
      <h3 id="role-pick" className="font-semibold">
        What kind of work does your Party do?
      </h3>
      <p className="mb-3 text-sm text-muted-foreground">You'll get a starter pack of rooms that fit it. You can change it any time in the Room library.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Your Party's role">
        {ROLE_IDS.map((r) => (
          <Button key={r} variant="outline" size="sm" disabled={busy} onClick={() => void pick(r)}>
            {ROLE_LABEL[r]}
          </Button>
        ))}
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void pick("")}>
          Show every pack
        </Button>
      </div>
    </section>
  );
}

export function BossRoomsTab() {
  const { boss, ready } = useBossSettings();
  const sessions = useBossSessions();
  const ready2 = !!(boss.source && (boss.source.kind !== "forms" || boss.source.map));
  const open = useMemo(() => openSessionCount(sessions.data ?? []), [sessions.data]);
  if (!ready) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <DoorOpen aria-hidden="true" className="mt-0.5 size-5 text-primary" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm">
            Run a common situation with your Party, vote privately on the three strengths it calls on, then talk it through. Over time, Mordecai shows what your work calls on, where the gaps are and who could mentor others.
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldAlert aria-hidden="true" className="size-3.5" />
            {NOT_FOR_REVIEW}
          </p>
        </div>
      </div>
      {!boss.rolePicked && <RolePicker />}
      {!ready2 && (
        <div className="rounded-xl border border-primary/50 bg-primary/5 p-4">
          <h3 className="mb-1 font-semibold">Set up voting (once)</h3>
          <p className="mb-3 text-sm text-muted-foreground">Crawlers vote on a Microsoft Form you own (or a SharePoint list). Mordecai reads it while a vote is open.</p>
          <VoteSourceSetup />
        </div>
      )}
      <Disclosure id="boss-sessions" title="Sessions" defaultOpen summary={open ? `${open} in progress` : `${sessions.data?.length ?? 0} so far`} headingLevel={3}>
        <div className="mt-3 space-y-4">
          <StartSession />
          <SessionList />
        </div>
      </Disclosure>
      <RoomLibrary />
      <BestiaryPanel />
      <GapPanel />
      <PartyThinkingMap />
      <ExportsPanel />
      <ClearFormDialog />
      {ready2 && (
        <Disclosure
          id="boss-source"
          title="Vote source"
          headingLevel={3}
          summary={
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 aria-hidden="true" className="size-3.5 text-emerald-400" />
              {boss.source?.kind === "forms" ? `Microsoft Form "${boss.source.title || "Boss Rooms"}"` : boss.source?.kind === "excel" ? "Form workbook in Excel" : `SharePoint list "${boss.source?.kind === "list" ? boss.source.list : ""}"`}
            </span>
          }
        >
          <div className="mt-3">
            <VoteSourceSetup />
          </div>
        </Disclosure>
      )}
    </div>
  );
}
