import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, Bot, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { blurCard, focusCard, useFocusProps } from "@/lib/focus-mode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Disclosure } from "@/components/strengths/disclosure";
import { useConfirm } from "@/hooks/use-confirm";
import { useBossChanges, useBossRooms, useBossSessions, useBossSettings } from "@/hooks/use-boss";
import { useRoster } from "@/hooks/use-team-data";
import { useAppStore } from "@/lib/store";
import { CATEGORY_IDS, CATEGORY_LABEL, PRESSURE_LABEL, ROLE_IDS, ROLE_LABEL } from "@/lib/boss-content";
import { checkRoom, packPressures, PRESSURES, wordCount } from "@/lib/boss-engine";
import { inPack, newId } from "@/lib/boss-store";
import { runsOf } from "@/lib/boss-session-view";
import { localToday } from "@/lib/day";
import { DOMAINS, type Domain } from "@/lib/roster";
import { type ApproachId, type Pressure, type Room } from "@/lib/boss-types";
import { BossLoot } from "@/components/boss/loot";
import { RaidBuilder } from "@/components/boss/raid-builder";
import { roomFromTree } from "@/lib/raid-tree";
import { blankRoom, forkIfNeeded } from "@/lib/boss-room";
import { cn } from "@/lib/utils";
import { labelWord, midWord } from "@/lib/skin";
import { GESTALT_SET_UP } from "@/lib/gestalt-settings";

function Findings({ room }: { room: Room }) {
  const roster = useRoster();
  const names = (roster.data?.people ?? []).map((p) => p.name);
  const f = checkRoom(room, names);
  return (
    <div aria-live="polite" className="space-y-1 text-sm">
      <p className="font-medium">Authoring check</p>
      {f.length === 0 ? (
        <p className="text-emerald-300">Passes the authoring standard.</p>
      ) : (
        <ul className="space-y-0.5">
          {f.map((x, i) => (
            <li key={i} className={x.level === "must fix" ? "text-amber-300" : "text-muted-foreground"}>
              <span className="font-semibold">{x.level === "must fix" ? "Must fix" : "Check"}: </span>
              {x.text}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Software can't tell whether a room has no right answer or points to one strength.{GESTALT_SET_UP && " Ask Gestalt for a review."}</p>
    </div>
  );
}

/** Edits one room. `onSaved` is called once the room is written, never on Cancel; the editor belongs to the room it opened with, so open each room under its own key. */
export function RoomEditor({ initial, onDone, onSaved }: { initial: Room; onDone: () => void; onSaved?: () => void }) {
  const [room, setRoom] = useState<Room>(initial);
  const changes = useBossChanges();
  const openAgent = useAppStore((s) => s.openAgent);
  const roster = useRoster();
  const set = (p: Partial<Room>) => setRoom((r) => ({ ...r, ...p }));
  const mustFix = checkRoom(room, (roster.data?.people ?? []).map((p) => p.name)).filter((f) => f.level === "must fix");
  const forked = forkIfNeeded(initial, room).key !== initial.key;
  const focusProps = useFocusProps("room-editor");
  useEffect(() => {
    focusCard("room-editor");
    return () => blurCard("room-editor");
  }, []);
  const save = async () => {
    if (!room.title.trim()) return void toast.error("Give the room a title.");
    const out = { ...forkIfNeeded(initial, room), updated: localToday() };
    try {
      await changes.room.mutateAsync(out);
    } catch {
      return; // the mutation has said "Couldn't save"; the editor stays open
    }
    toast.success(forked ? "Saved as your own copy." : "Room saved.");
    onSaved?.();
    onDone();
  };
  return (
    <div {...focusProps} className="space-y-3 rounded-xl border bg-card p-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1 md:col-span-3">
          <Label htmlFor="room-title">Title</Label>
          <Input id="room-title" value={room.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="room-cat">Work category</Label>
          <NativeSelect id="room-cat" value={room.category} onChange={(e) => set({ category: e.target.value as Room["category"] })}>
            {CATEGORY_IDS.map((c) => (
              <NativeSelectOption key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="room-type">Type</Label>
          <NativeSelect id="room-type" value={room.type} onChange={(e) => set({ type: e.target.value as Room["type"] })}>
            <NativeSelectOption value="single">Single</NativeSelectOption>
            <NativeSelectOption value="raid">{labelWord("raid")} (action, reaction, counteraction)</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="room-ref">Reference</Label>
          <NativeSelect id="room-ref" value={room.referenceType} onChange={(e) => set({ referenceType: e.target.value as Room["referenceType"] })}>
            <NativeSelectOption value="none">None</NativeSelectOption>
            <NativeSelectOption value="judgment">Judgment (a panel, or Gestalt's draft)</NativeSelectOption>
            <NativeSelectOption value="consensus">Consensus (other {midWord("party", true)})</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <legend className="mb-1 text-sm font-medium">Pressures</legend>
        {PRESSURES.map((p) => (
          <label key={p} className="flex items-center gap-1.5">
            <Checkbox checked={room.pressures.includes(p)} onCheckedChange={(v) => set({ pressures: v === true ? [...room.pressures, p] : room.pressures.filter((x) => x !== p) })} />
            {PRESSURE_LABEL[p as Pressure]}
          </label>
        ))}
      </fieldset>
      <div className="space-y-1">
        <Label htmlFor="room-happening">What's happening ({wordCount(room.happening)} words; 60–120, end on a "would" question)</Label>
        <Textarea id="room-happening" rows={5} value={room.happening} onChange={(e) => set({ happening: e.target.value })} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {(
          [
            ["involved", "Who's involved"],
            ["stakes", "Stakes and time horizon"],
            ["success", "What success looks like"],
            ["constraints", "Constraints"],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className="space-y-1">
            <Label htmlFor={`room-${k}`}>{label}</Label>
            <Input id={`room-${k}`} value={room[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<Room>)} />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Approach options (one per domain; the domain stays hidden from voters)</p>
        {room.approaches.map((a, i) => (
          <div key={a.id} className="grid gap-2 sm:grid-cols-[2rem_1fr_12rem] sm:items-center">
            <span className="font-mono font-bold">{a.id}</span>
            <Input aria-label={`Approach ${a.id}`} value={a.text} onChange={(e) => set({ approaches: room.approaches.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })} />
            <NativeSelect aria-label={`Approach ${a.id} domain`} value={a.domain} onChange={(e) => set({ approaches: room.approaches.map((x, k) => (k === i ? { ...x, domain: e.target.value as Domain } : x)) })}>
              {DOMAINS.map((d) => (
                <NativeSelectOption key={d} value={d}>
                  {d}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ))}
      </div>
      {room.type === "raid" && <RaidBuilder room={room} names={(roster.data?.people ?? []).map((p) => p.name)} onImport={(t) => setRoom((r) => ({ ...r, ...roomFromTree(t) }))} />}
      <Findings room={room} />
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={!!room.anonymized} onCheckedChange={(v) => set({ anonymized: v === true })} />I checked that this room names no customer, company or person.
      </label>
      {forked && <p className="text-xs text-muted-foreground">You changed a starter room's scenario, so saving makes your own copy. The original stays for fair comparisons.</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={changes.room.isPending || mustFix.length > 0 || !room.anonymized}>
          Save room
        </Button>
        {GESTALT_SET_UP && (
          <Button
            variant="outline"
            onClick={() =>
              openAgent(
                // wording-ok: "room-review loot box" is the kind of loot Gestalt reads, under every Skin
                `Review my ${labelWord("bossRoom")} "${room.title}" (room key ${room.key}) against the ${midWord("bossRoom", true)} judgment rules: no right answer, and it doesn't point to one strength. Drop the review as a room-review loot box.\n\n${room.happening}`,
              )
            }
          >
            <Bot aria-hidden="true" className="size-4" /> Ask Gestalt to review
          </Button>
        )}
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function RoomLibrary() {
  const { rooms } = useBossRooms();
  const sessions = useBossSessions();
  const { boss, save } = useBossSettings();
  const changes = useBossChanges();
  const confirm = useConfirm();
  // The room on screen, and what to call when it's saved (set only for a room opened from a Loot box). Each open gets its own `openId`, so a fresh editor.
  const [editing, setEditing] = useState<{ room: Room; onSaved?: () => void; openId: number } | null>(null);
  const opened = useRef(0);
  const openRoom = (room: Room, onSaved?: () => void) => setEditing({ room, onSaved, openId: ++opened.current });
  const [showArchived, setShowArchived] = useState(false);
  const pack = useMemo(() => inPack(rooms, boss.role), [rooms, boss.role]);
  const visible = pack.filter((r) => !!r.archived === showArchived);
  const cover = packPressures(pack);
  const runs = (key: string) => runsOf(sessions.data ?? [], key);
  return (
    <Disclosure
      id="boss-library"
      title="Room library"
      headingLevel={3}
      summary={`${pack.filter((r) => !r.archived).length} rooms${boss.role ? ` · ${ROLE_LABEL[boss.role]} pack` : ""}${cover.missing.length ? ` · missing pressures: ${cover.missing.map((p) => PRESSURE_LABEL[p as Pressure].toLowerCase()).join(", ")}` : ""}`}
    >
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="boss-role">Your {midWord("party")}'s role (starter pack)</Label>
            <NativeSelect id="boss-role" value={boss.role} onChange={(e) => void save({ role: e.target.value as typeof boss.role, rolePicked: true })}>
              <NativeSelectOption value="">All packs</NativeSelectOption>
              {ROLE_IDS.map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {ROLE_LABEL[r]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button size="sm" onClick={() => openRoom(blankRoom())}>
            <Plus aria-hidden="true" className="size-4" /> Write a room
          </Button>
          <Button size="sm" variant="ghost" aria-pressed={showArchived} onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? "Show active rooms" : "Show archived"}
          </Button>
        </div>
        <p className="text-sm">
          <span className="font-medium">Pressure coverage: </span>
          {PRESSURES.map((p) => (
            <span key={p} className={cn("mr-2 inline-block", cover.covered.includes(p) ? "" : "text-muted-foreground line-through")}>
              {PRESSURE_LABEL[p as Pressure]}
            </span>
          ))}
        </p>
        <BossLoot onDraft={openRoom} />
        {editing && <RoomEditor key={editing.openId} initial={editing.room} onSaved={editing.onSaved} onDone={() => setEditing(null)} />}
        <ul className="divide-y rounded-lg border">
          {visible.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center gap-2 p-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {r.title}
                  {r.type === "raid" && <span className="ml-1 rounded bg-red-500/20 px-1 text-xs">{labelWord("raid")}</span>}
                  {r.source !== "starter" && <span className="ml-1 rounded bg-muted px-1 text-xs">Yours</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {CATEGORY_LABEL[r.category]} · {r.pressures.map((p) => PRESSURE_LABEL[p]).join(", ")}
                  {r.review ? ` · Gestalt review: ${r.review.pass ? "passed" : "needs changes"}` : ""}
                  {r.referenceType !== "none" ? ` · Reference: ${r.referenceType === "consensus" ? "Consensus" : r.reference?.label === "gestalt" ? "Judgment (Gestalt draft)" : "Judgment"}` : ""}
                  {runs(r.key).length ? ` · run ${runs(r.key).length}×` : ""}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => openRoom(r)} aria-label={`Edit ${r.title}`}>
                <Pencil aria-hidden="true" className="size-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => openRoom({ ...r, key: newId("room"), source: "custom", basedOn: r.source === "starter" ? r.key : r.basedOn, title: `${r.title} (copy)`, archived: false })} aria-label={`Duplicate ${r.title}`}>
                <Copy aria-hidden="true" className="size-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => changes.room.mutate({ ...r, archived: !r.archived })} aria-label={`${r.archived ? "Restore" : "Archive"} ${r.title}`}>
                {r.archived ? <ArchiveRestore aria-hidden="true" className="size-4" /> : <Archive aria-hidden="true" className="size-4" />}
              </Button>
              {r.source !== "starter" && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${r.title}`}
                  onClick={async () => {
                    const n = runs(r.key).length;
                    if (!(await confirm({ title: `Delete "${r.title}"?`, description: n ? `Its ${n} session${n === 1 ? "" : "s"} and their votes are deleted too.` : "This can't be undone.", destructive: true, confirmLabel: "Delete room" }))) return;
                    changes.removeRoom.mutate({ key: r.key, sessions: runs(r.key) });
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              )}
            </li>
          ))}
          {visible.length === 0 && <li className="p-3 text-sm text-muted-foreground">{showArchived ? "No archived rooms." : "No rooms in this pack yet."}</li>}
        </ul>
      </div>
    </Disclosure>
  );
}

export type { ApproachId };
