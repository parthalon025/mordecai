import { groupName, openSessionCount, sessionLinkLabel, whoPlaysLine } from "@/lib/boss-session-view";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, DoorOpen, Loader2, Play, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { Disclosure } from "@/components/strengths/disclosure";
import { raidTreesKey, useBossRooms, useBossSessions, useBossSettings, useSetUpSession } from "@/hooks/use-boss";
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
import { DEFAULT_SESSION_SETTINGS, raidStartCheck, whoPlays } from "@/lib/boss-session";
import { inPack } from "@/lib/boss-store";
import { fetchRaidTrees } from "@/lib/raid-store";
import { useQuery } from "@tanstack/react-query";
import { formatDate } from "@/lib/development";
import type { RoleId, Session } from "@/lib/boss-types";
import { fromSkin, labelWord, midWord, productName } from "@/lib/skin";

const STATUS_LABEL: Record<Session["status"], string> = fromSkin(() => ({
  draft: "Not started",
  panel: "Panel voting",
  read: "Reading",
  vote1: `${labelWord("vote1")} open`,
  roundrobin: "Round robin",
  discussion: "Discussion",
  vote2: `${labelWord("vote2")} open`,
  revealed: "Revealed",
  raid: labelWord("raid"),
  merge: labelWord("merge"),
  review: "Review",
  closed: "Closed",
}));

/** The development-only note, naming Boss Rooms in the Skin's words. */
export const notForReview = () => `${labelWord("bossRoom", true)} is a development tool. Its data is not for performance reviews, hiring, promotion or pay.`;

/** "Who plays: …" before a Session is set up; the Sessions form and the Raids tab both show it. */
export function WhoPlays({ group }: { group: Session["group"] }) {
  return (
    <p>
      <span className="font-medium">Who plays: </span>
      {whoPlaysLine(group)}
    </p>
  );
}

function StartSession() {
  const { rooms } = useBossRooms();
  const { boss, source } = useBossSettings();
  const roster = useRoster();
  const { guild } = useScope();
  const { setUp, busy } = useSetUpSession();
  const [roomKey, setRoomKey] = useState("");
  const [wholeParty, setWholeParty] = useState(false);
  const [want, setWant] = useState(DEFAULT_SESSION_SETTINGS.wantToLead);
  const [approach, setApproach] = useState(DEFAULT_SESSION_SETTINGS.approachRound);
  const [managerVotes, setManagerVotes] = useState(DEFAULT_SESSION_SETTINGS.managerVotes);
  const live = rooms.filter((r) => !r.archived);
  const pack = inPack(live, boss.role);
  const room = live.find((r) => r.key === roomKey) ?? pack[0];
  const group = whoPlays(wholeParty ? undefined : guild, (roster.data?.people ?? []).map((p) => p.name));
  const members = group.members;
  const isRaid = room?.type === "raid";
  const trees = useQuery({ queryKey: raidTreesKey(room?.key ?? ""), queryFn: () => fetchRaidTrees(room!.key), enabled: isRaid });
  const raidCheck = isRaid && trees.data ? raidStartCheck(trees.data) : null;
  const raidProblems = raidCheck?.problems ?? [];
  const raidBlocked = isRaid && !raidCheck?.tree;

  const start = () => room && setUp({ room, group, settings: { ...DEFAULT_SESSION_SETTINGS, wantToLead: want, approachRound: approach, managerVotes }, tree: raidCheck?.tree ?? null });

  const byCategory = CATEGORY_IDS.map((c) => ({ c, rooms: pack.filter((r) => r.category === c) })).filter((g) => g.rooms.length);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="boss-room">{labelWord("bossRoom")}</Label>
          <NativeSelect id="boss-room" value={room?.key ?? ""} onChange={(e) => setRoomKey(e.target.value)} className="w-full">
            {byCategory.map((g) => (
              <NativeSelectOptGroup key={g.c} label={CATEGORY_LABEL[g.c]}>
                {g.rooms.map((r) => (
                  <NativeSelectOption key={r.key} value={r.key}>
                    {r.title}
                    {r.type === "raid" ? ` (${labelWord("raid")})` : ""}
                    {r.source !== "starter" ? " (yours)" : ""}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
          {boss.role && <p className="text-xs text-muted-foreground">Showing the {ROLE_LABEL[boss.role]} pack and your own rooms.</p>}
        </div>
        <div className="space-y-2 text-sm">
          <WhoPlays group={group} />
          {guild && (
            <label className="flex items-center gap-2">
              <Switch checked={wholeParty} onCheckedChange={setWholeParty} aria-label={`Run it for the whole ${midWord("party")} instead`} />
              Run it for the whole {midWord("party")} instead
            </label>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <Switch checked={want} onCheckedChange={setWant} /> Ask "Want to lead this?"
        </label>
        <label className="flex items-center gap-2">
          <Switch checked={approach} onCheckedChange={setApproach} /> {labelWord("approachRound")}
        </label>
        <label className="flex items-center gap-2">
          <Switch checked={managerVotes} onCheckedChange={setManagerVotes} /> I'll vote too (flagged and left out of the numbers)
        </label>
      </div>
      {isRaid && trees.isPending && <p className="text-sm text-muted-foreground">Checking the {midWord("raid")} tree…</p>}
      {isRaid && trees.isError && <p className="text-sm text-amber-300">The {midWord("raid")} tree could not be read. Try again in a moment.</p>}
      {raidProblems.length > 0 && (
        <ul aria-label={`Before this ${midWord("raid")} can run`} className="list-disc pl-5 text-sm text-amber-300">
          {raidProblems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <Button onClick={() => void start()} disabled={!room || !source || busy !== null || members.length === 0 || raidBlocked}>
        {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Play aria-hidden="true" className="size-4" />}
        Set up the session
      </Button>
      {!source && <p className="text-xs text-muted-foreground">Link a vote source first.</p>}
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
              {formatDate(s.date, "MMM d")} · {groupName(s.group)} · {STATUS_LABEL[s.status]}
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
        What kind of work does your {midWord("party")} do?
      </h3>
      <p className="mb-3 text-sm text-muted-foreground">You'll get a starter pack of rooms that fit it. You can change it any time in the Room library.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Your ${midWord("party")}'s role`}>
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
  const { boss, ready, source } = useBossSettings();
  const sessions = useBossSessions();
  const ready2 = !!source?.ready;
  const open = useMemo(() => openSessionCount(sessions.data ?? []), [sessions.data]);
  if (!ready) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <DoorOpen aria-hidden="true" className="mt-0.5 size-5 text-primary" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm">
            Run a common situation with your {midWord("party")}, vote privately on the three strengths it calls on, then talk it through. Over time, {productName()} shows what your work calls on, where the gaps are and who could mentor others.
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldAlert aria-hidden="true" className="size-3.5" />
            {notForReview()}
          </p>
        </div>
      </div>
      {!boss.rolePicked && <RolePicker />}
      {!ready2 && (
        <div className="rounded-xl border border-primary/50 bg-primary/5 p-4">
          <h3 className="mb-1 font-semibold">Set up voting (once)</h3>
          <p className="mb-3 text-sm text-muted-foreground">{labelWord("crawler", true)} vote on a Microsoft Form you own (or a SharePoint list). {productName()} reads it while a vote is open.</p>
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
              {source?.label}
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
