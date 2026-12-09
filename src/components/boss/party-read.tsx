import { useId, useMemo, useState } from "react";
import { Anchor, ClipboardCopy, ClipboardPaste, FileJson, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/copy-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { HiddenPlaceholder, usePresentingOn } from "@/components/strengths/private";
import { MAX_PASTE } from "@/components/boss/copilot-round-trip";
import { useBossChanges, useBossSessions, useBossSettings } from "@/hooks/use-boss";
import { useScope } from "@/hooks/use-guilds";
import { useRoster } from "@/hooks/use-team-data";
import { CATEGORY_IDS, CATEGORY_LABEL } from "@/lib/boss-content";
import { blankRoom } from "@/lib/boss-room";
import type { RoomCategory, Session } from "@/lib/boss-types";
import { fillNextBrief } from "@/lib/copilot-briefs";
import { nextTarget, partyRead, scrubNames } from "@/lib/party-read";
import { importRaid, roomFromTree } from "@/lib/raid-tree";
import { saveImportedRaid } from "@/lib/raid-store";
import { saveTextFile } from "@/lib/save-file";
import { labelWord, midWord } from "@/lib/skin";

// The feedback loop for one played Session (ADR 0008): the totals-only Party
// read, the anchor room, and "Draft next vignette" through the Copilot round trip.

const today = () => new Date().toISOString().slice(0, 10);

export function PartyReadPanel({ s }: { s: Session }) {
  const ids = useId();
  const presenting = usePresentingOn();
  const sessions = useBossSessions();
  const { boss, th, save } = useBossSettings();
  const roster = useRoster();
  const changes = useBossChanges();
  const [category, setCategory] = useState<RoomCategory | "">("");
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const anchor = boss.anchors?.[s.group.key] ?? "";
  const { guilds } = useScope();
  const scrub = useMemo(() => scrubNames({ roster: (roster.data?.people ?? []).map((p) => p.name), members: s.group.members, group: s.group, guilds }), [roster.data, s.group, guilds]);
  const read = useMemo(() => partyRead(s, { sessions: sessions.data ?? [], anchorRoom: anchor, today: today(), names: scrub.names, groups: scrub.groups, th }), [s, sessions.data, anchor, scrub, th]);
  const p = read.packet;
  const tooLong = paste.length > MAX_PASTE;

  if (presenting) return <HiddenPlaceholder label={labelWord("partyRead")} compact />;

  const setAnchor = async (on: boolean) => {
    const next = { ...(boss.anchors ?? {}) };
    if (on) next[s.group.key] = s.roomKey;
    else delete next[s.group.key];
    await save({ anchors: next });
    setStatus(on ? `"${s.room.title}" is now this ${midWord("party")}'s ${midWord("anchorRoom")}. Rerun it each quarter.` : `No ${midWord("anchorRoom")} for this ${midWord("party")}.`);
  };

  const exportRead = () => {
    if (!p) return;
    saveTextFile(JSON.stringify(p, null, 2) + "\n", `party-read-${p.session.date}.json`);
    // wording-ok: party-read-<date>.json is the saved file name
    setStatus(`${labelWord("partyRead")} saved as party-read-${p.session.date}.json. Totals only.`);
  };

  const importDraft = async () => {
    if (!paste.trim() || tooLong) return;
    const res = importRaid(paste, { names: scrub.names });
    if (!res.tree) {
      setStatus(`Not imported: ${res.errors.issues.length} problem${res.errors.issues.length === 1 ? "" : "s"} in the shape. Open the draft ${midWord("raid")} in the Library to fix it with Copilot.`);
      return;
    }
    setBusy(true);
    try {
      const room = { ...blankRoom(), ...roomFromTree(res.tree), type: "raid" as const, updated: new Date().toISOString() };
      await changes.room.mutateAsync(room);
      await saveImportedRaid(room.key, res.tree);
      setPaste("");
      setStatus(`"${room.title}" arrived as a draft ${midWord("raid")} in the Library. Check it and lock it before your ${midWord("party")} plays it.`);
    } catch {
      setStatus("The draft could not be saved. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${ids}-h`} className="space-y-3 rounded-xl border bg-card p-4 text-sm" data-pdf-exclude>
      <h2 id={`${ids}-h`} className="font-semibold">{labelWord("partyRead")} and {midWord("nextVignette")}</h2>
      <div className="flex items-start gap-2">
        <Checkbox id={`${ids}-anchor`} checked={anchor === s.roomKey} onCheckedChange={(v) => void setAnchor(v === true)} aria-describedby={`${ids}-anchor-help`} />
        <div>
          <Label htmlFor={`${ids}-anchor`} className="flex items-center gap-1.5">
            <Anchor aria-hidden="true" className="size-4" /> This {midWord("party")}'s {midWord("anchorRoom")}
          </Label>
          <p id={`${ids}-anchor-help`} className="text-xs text-muted-foreground">One {midWord("raid")} per {midWord("party")}, rerun each quarter so change stays visible.</p>
        </div>
      </div>
      {!p ? (
        <p className="text-muted-foreground">{read.problem}</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            <Lock aria-hidden="true" className="mr-1 inline size-3.5" />
            Totals only: domain splits, top themes, agreement, option counts, reason-tag counts and history. No names, {labelWord("crawler")} IDs, single answers or why text. In a small {midWord("party")} a count of 1 can still point to a person.
          </p>
          <ul className="space-y-0.5 text-xs" aria-label={`${labelWord("partyRead")} history`}>
            <li>
              {p.session.voterCount} voter{p.session.voterCount === 1 ? "" : "s"}, {p.moves.length} move{p.moves.length === 1 ? "" : "s"}, {p.history.sessionsInProblemSet} Session{p.history.sessionsInProblemSet === 1 ? "" : "s"} in {CATEGORY_LABEL[p.problemSet.category]}
            </li>
            <li>Last pressed: {p.history.lastPressedDomains.length ? p.history.lastPressedDomains.join(", ") : "none yet"}</li>
            {!p.history.anchorDue && <li>The {midWord("nextVignette")} would press {nextTarget(p)}.</li>}
          </ul>
          {p.history.anchorDue && (
            <p role="note" className="rounded-md border border-amber-500/40 p-2 text-xs">
              The quarterly {midWord("anchorRoom")} is due. Run it before the {midWord("nextVignette")}; drafting stays off until then.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={exportRead}>
              <FileJson aria-hidden="true" className="size-4" /> Export {midWord("partyRead")}
            </Button>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-cat`} className="text-xs">
                Category for the {midWord("nextVignette")}
              </Label>
              <NativeSelect id={`${ids}-cat`} size="sm" value={category} onChange={(e) => setCategory(e.target.value as RoomCategory | "")}>
                <NativeSelectOption value="">Same as this {midWord("raid")}</NativeSelectOption>
                {CATEGORY_IDS.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <CopyButton
              size="sm"
              text={() => fillNextBrief(p, category)}
              what={`The ${midWord("nextVignette")} brief`}
              hint="Paste it into Copilot."
              file="copilot-brief-next-vignette.txt"
              onOutcome={(_outcome, text) => setStatus(text)}
              disabled={p.history.anchorDue}
            >
              <ClipboardCopy aria-hidden="true" className="size-4" /> Draft {midWord("nextVignette")}
            </CopyButton>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${ids}-paste`}>Paste the {midWord("nextVignette")}</Label>
            <Textarea id={`${ids}-paste`} value={paste} rows={3} spellCheck={false} className="font-mono text-xs" onChange={(e) => setPaste(e.target.value)} aria-describedby={`${ids}-paste-help`} aria-invalid={tooLong || undefined} />
            <p id={`${ids}-paste-help`} className={tooLong ? "text-xs text-amber-300" : "text-xs text-muted-foreground"}>
              {tooLong ? `This is longer than ${MAX_PASTE.toLocaleString()} characters. Paste only the ${midWord("raid")}.` : `Copilot's reply arrives as a draft ${midWord("raid")} in the Library for your approval. Gestalt's drafts arrive as ${midWord("lootBox", true)}.`}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => void importDraft()} disabled={!paste.trim() || tooLong || busy}>
              <ClipboardPaste aria-hidden="true" className="size-4" /> Check and add draft
            </Button>
          </div>
        </>
      )}
      <p role="status" aria-live="polite" className="text-xs">
        {status}
      </p>
    </section>
  );
}
