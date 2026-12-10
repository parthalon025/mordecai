import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Award, Lock, NotebookPen, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useConfirm } from "@/hooks/use-confirm";
import { useNotes, useNotesChanges } from "@/hooks/use-team-data";
import { localToday } from "@/lib/day";
import { achieve } from "@/lib/fun";
import { circlesOfImpact } from "@/lib/company-model";
import { circleName, type CircleId } from "@/lib/paths";
import type { Person } from "@/lib/roster";
import { Disclosure } from "@/components/strengths/disclosure";
import { useDisclosure } from "@/lib/disclosure";
import {
  SAVE_ERROR,
  canSaveNote,
  deleteNoteLabel,
  deleteNotePrompt,
  duelLogView,
  noteDateLabel,
  noteDraft,
  recognitionDraft,
  recognitionSaved,
  recognitionView,
} from "@/lib/manager-notes-view";
import { fill } from "@/lib/skin";

/* ---------- Recognition ---------- */

export function RecognitionCard({ person }: { person: Person }) {
  const notes = useNotes();
  const { recognize } = useNotesChanges();
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState("");
  const [circle, setCircle] = useState<CircleId | "">("");
  const view = recognitionView(person, notes.data);
  const { first, style, ideas } = view;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const recognition = recognitionDraft(how, circle, localToday());
    if (!recognition) return;
    recognize.mutate(
      { name: person.name, recognition },
      {
        onSuccess: () => {
          const saved = recognitionSaved(view.tally, circle, person.name);
          if (saved.fullCombo) achieve("full-combo");
          toast.success(saved.title, { description: saved.description });
          setHow("");
          setCircle("");
          setOpen(false);
        },
        onError: () => toast.error(SAVE_ERROR),
      },
    );
  }

  return (
    <Disclosure
      id="recognize"
      private
      icon={<Award aria-hidden="true" className="size-4 text-primary" />}
      title={<>Recognize {first}</>}
      summary={view.summary}
    >
      <p className="mt-2 text-sm font-medium">{style.label}</p>
      <p className="text-sm text-muted-foreground">{style.how}</p>
      {ideas.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {ideas.map((i) => (
            <li key={i.theme}>
              <span className="font-semibold">{i.theme}: </span>
              {i.text}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Preferences vary. Ask {first} how they like to be recognized.</p>

      <div className="mt-3 border-t pt-3">
        {notes.isPending ? (
          <Skeleton className="h-5 w-40" />
        ) : (
          <p className="text-sm">{view.last}</p>
        )}
        {view.recent.length > 0 && (
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground" aria-label="Recent recognition">
            {view.recent.map((r) => (
              <li key={r.id}>{r.text}</li>
            ))}
          </ul>
        )}
        {!view.circles && view.tagHint && <p className="mt-1 text-xs text-muted-foreground">{view.tagHint}</p>}
        {view.circles && (
          <p className="mt-1 text-xs" aria-label="Circles of impact recognized">
            {view.circles}
            {view.gap && <span className="block text-amber-700 dark:text-amber-300">{view.gap}</span>}
          </p>
        )}
        {open ? (
          <form onSubmit={onSubmit} className="mt-2 space-y-2">
            <Label htmlFor="recognition-how">What did you recognize?</Label>
            <Textarea
              id="recognition-how"
              value={how}
              onChange={(e) => setHow(e.target.value)}
              rows={2}
              placeholder="Thanked them in standup for unblocking the release"
            />
            {view.tagHint && (
            <fieldset className="space-y-1">
              <legend className="text-xs text-muted-foreground">Circle of impact (optional)</legend>
              <ToggleGroup
                type="single"
                value={circle}
                onValueChange={(v) => setCircle(v as CircleId | "")}
                className="flex flex-wrap justify-start gap-1.5"
                aria-label="Circle of impact"
              >
                {circlesOfImpact().map((c) => (
                  <ToggleGroupItem
                    key={c.id}
                    value={c.id}
                    variant="outline"
                    size="sm"
                    aria-label={circleName(c.id)}
                    title={`${c.label}: ${c.hint}`}
                    className="rounded-full! border px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {c.name}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {circle && <p className="text-xs text-muted-foreground">{circleName(circle)}</p>}
            </fieldset>
            )}
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={!how.trim() || recognize.isPending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <Button size="sm" variant="outline" className="mt-2" onClick={() => setOpen(true)} disabled={notes.isError}>
            <Plus aria-hidden="true" className="size-4" />
            Log recognition
          </Button>
        )}
      </div>
    </Disclosure>
  );
}

/* ---------- 1:1 notes ---------- */

function NoteForm({ person, onDone }: { person: Person; onDone: () => void }) {
  const { add } = useNotesChanges();
  const [date, setDate] = useState(localToday());
  const [talked, setTalked] = useState("");
  const [quest, setQuest] = useState("");
  const [followUps, setFollowUps] = useState("");
  const form = { date, talked, quest, followUps };
  const canSave = canSaveNote(form);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const note = noteDraft(form);
    if (!note) return;
    add.mutate(
      { name: person.name, note },
      {
        onSuccess: () => {
          toast.success(fill("{Duel:plain} note saved"), { description: person.name });
          onDone();
        },
        onError: () => toast.error(SAVE_ERROR),
      },
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-lg border bg-muted/40 p-3 md:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="note-date">Date</Label>
        <Input id="note-date" type="date" value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} className="w-44" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note-quest">{fill("How their {quest} is going")}</Label>
        <Input id="note-quest" value={quest} onChange={(e) => setQuest(e.target.value)} placeholder="Halfway; first draft shared" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note-talked">What you talked about</Label>
        <Textarea id="note-talked" value={talked} onChange={(e) => setTalked(e.target.value)} rows={3} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note-followups">Follow-ups, one per line</Label>
        <Textarea
          id="note-followups"
          value={followUps}
          onChange={(e) => setFollowUps(e.target.value)}
          rows={3}
          placeholder={fill("Intro to the platform {guild}\nShare the Q3 roadmap")}
        />
      </div>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" size="sm" disabled={!canSave || add.isPending}>
          Save note
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function OneOnOneNotes({ person }: { person: Person }) {
  const notes = useNotes();
  const { followUp, remove } = useNotesChanges();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const view = duelLogView(person.name, notes.data, notes.isPending, showAll);
  const { first, open } = view;

  const setOpenSection = useDisclosure((st) => st.set);
  const toggle = (noteId: string, followUpId: string, done: boolean) =>
    followUp.mutate({ name: person.name, noteId, followUpId, done }, { onError: () => toast.error(SAVE_ERROR) });

  async function onDelete(id: string, date: string) {
    const ok = await confirm(deleteNotePrompt(date));
    if (ok) remove.mutate({ name: person.name, id }, { onError: () => toast.error(SAVE_ERROR) });
  }

  return (
    <Disclosure
      id="notes"
      private
      icon={<NotebookPen aria-hidden="true" className="size-4 text-primary" />}
      title={fill("{Duel} log (1:1 notes)")}
      actions={
        !adding && (
          <Button
            size="sm"
            onClick={() => {
              setOpenSection("notes", true);
              setAdding(true);
            }}
            disabled={notes.isPending || notes.isError}
          >
            <Plus aria-hidden="true" className="size-4" />
            {fill("Log {duel:a,plain}")}
          </Button>
        )
      }
      summary={view.summary}
    >
      <div className="mt-3 space-y-4">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="size-3.5" />
          Private to you. Saved in your OneDrive, and kept out of emails, PDFs, the handoff guide and the roster Gestalt reads.
        </p>
        {adding && <NoteForm person={person} onDone={() => setAdding(false)} />}

        {notes.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : notes.isError ? (
          <p className="text-sm text-destructive">Couldn't load your notes from OneDrive. Use Refresh to try again.</p>
        ) : (
          <>
            <div>
              <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                Open follow-ups · {open.length}
              </h3>
              {open.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing open with {first}.</p>
              ) : (
                <ul className="space-y-1.5">
                  {open.map((o) => (
                    <li key={o.item.id} className="flex items-start gap-2 text-sm">
                      <Checkbox
                        id={`fu-${o.item.id}`}
                        checked={false}
                        onCheckedChange={() => toggle(o.noteId, o.item.id, true)}
                        disabled={followUp.isPending}
                        className="mt-0.5"
                      />
                      <Label htmlFor={`fu-${o.item.id}`} className="font-normal">
                        {o.item.text} <span className="text-xs text-muted-foreground">{o.from}</span>
                      </Label>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                History · {view.total}
              </h3>
              {view.total === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {fill("No notes yet. Log your next {duel:plain} with")}{" "}{first} to track follow-ups and progress over time.
                </p>
              ) : (
                <ol className="space-y-3 border-l pl-4">
                  {view.shown.map((n) => (
                    <li key={n.id} className="relative">
                      <span aria-hidden="true" className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-primary" />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{noteDateLabel(n.date)}</p>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          aria-label={deleteNoteLabel(n.date)}
                          onClick={() => void onDelete(n.id, n.date)}
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                      {n.talked && <p className="text-sm whitespace-pre-line">{n.talked}</p>}
                      {n.quest && (
                        <p className="text-sm">
                          <span className="font-semibold">{fill("{Quest}:")}{" "}</span>
                          {n.quest}
                        </p>
                      )}
                      {n.followUps.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-sm">
                          {n.followUps.map((f) => (
                            <li key={f.id} className="flex items-start gap-2">
                              <Checkbox
                                id={`h-${f.id}`}
                                checked={f.done}
                                onCheckedChange={(v) => toggle(n.id, f.id, v === true)}
                                disabled={followUp.isPending}
                                className="mt-0.5"
                              />
                              <Label htmlFor={`h-${f.id}`} className={f.done ? "font-normal text-muted-foreground line-through" : "font-normal"}>
                                {f.text}
                              </Label>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {view.toggle && (
                <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShowAll((v) => !v)}>
                  {view.toggle}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Disclosure>
  );
}
