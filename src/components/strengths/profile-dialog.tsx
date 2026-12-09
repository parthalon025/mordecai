import { namesMatch } from "@/lib/names";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, ClipboardCopy, FileText, FileUp, ListOrdered, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { todayIso } from "@/lib/development";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, DomainBadge, RankChip } from "@/components/strengths/primitives";
import { useRoster, useRosterChanges, useSaveInsights } from "@/hooks/use-team-data";
import { useGuildChanges, useScope } from "@/hooks/use-guilds";
import { searchPeople } from "@/lib/directory";
import { replaceToken } from "@/lib/theme-parse";
import { ingest, type IngestResult } from "@/lib/ingest";
import { useAppStore } from "@/lib/store";
import { RankFixer } from "@/components/strengths/rank-fixer";
import {
  imageAsk,
  afterImport,
  cancelSlots,
  crawlerSave,
  directoryLookupFor,
  emptyDraft,
  enterByHand,
  footerMatch,
  footerSearchTerm,
  importDetails,
  intakeView,
  nameFromDirectory,
  pasteInstead,
  placeTheRest,
  removeReport,
  saveError,
  startImport,
  type IntakeDraft,
} from "@/lib/crawler-intake";
import { fill } from "@/lib/skin";

function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

async function directoryMatch(footerName: string): Promise<string> {
  const first = footerSearchTerm(footerName);
  if (!first) return "";
  try {
    return footerMatch(footerName, await searchPeople(first, 25));
  } catch {
    return "";
  }
}

export function ProfileForm({
  defaultName,
  onDone,
  stay = false,
  submitLabel,
}: {
  defaultName: string;
  onDone: () => void;
  /** Stay on the current screen after saving (used inside the walkthrough). */
  stay?: boolean;
  submitLabel?: string;
}) {
  const navigate = useNavigate();
  const roster = useRoster();
  const { upsert } = useRosterChanges();
  const saveInsights = useSaveInsights();
  const [draft, setDraft] = useState<IntakeDraft>(() => emptyDraft(defaultName));
  const { name, text, report, issue, slots, consent } = draft;
  const set = (patch: Partial<IntakeDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [reading, setReading] = useState(false);
  const openAgent = useAppStore((s) => s.openAgent);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    setDraft(startImport);
    setDetails("");
    setReading(true);
    try {
      const r = await ingest({ kind: "pdf", fileName: file.name, mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
      setDraft((d) => afterImport(d, r, name));
      const footer = directoryLookupFor(r, name);
      if (footer) {
        const found = await directoryMatch(footer);
        if (found) setDraft((d) => ({ ...d, name: nameFromDirectory(d.name, r, found) }));
      }
    } finally {
      setReading(false);
    }
  }
  async function copyDetails(r: IngestResult) {
    const details = importDetails(r);
    // Embedded hosts can block the clipboard; then show the details to copy by hand.
    const doc = document as Document & { permissionsPolicy?: { allowsFeature: (f: string) => boolean }; featurePolicy?: { allowsFeature: (f: string) => boolean } };
    const policy = doc.permissionsPolicy ?? doc.featurePolicy;
    if (!navigator.clipboard || policy?.allowsFeature("clipboard-write") === false) return setDetails(details);
    try {
      await navigator.clipboard.writeText(details);
      toast.success("Details copied", { description: "File facts only: no names, themes or report text." });
    } catch {
      setDetails(details);
    }
  }
  const term = useDebounced(name.trim(), 300);
  const matches = useQuery({
    queryKey: ["dir", "search", term.toLowerCase()],
    queryFn: () => searchPeople(term),
    enabled: term.length >= 3,
    staleTime: 10 * 60 * 1000,
  });
  const { guild } = useScope();
  const guildChanges = useGuildChanges();
  const exactPick = matches.data?.some((m) => namesMatch(m.displayName, name));
  const ctx = { people: roster.data?.people ?? [], guild, busy: upsert.isPending || reading };
  const view = intakeView(draft, ctx);
  const { pasted, themes, dominant, typed, existing, canSave } = view;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const save = crawlerSave(draft, ctx, todayIso());
    if (!save) return;
    setError(null);
    upsert.mutate(save.profile, {
      onSuccess: () => {
        if (save.insights) saveInsights.mutate(save.insights, { onError: (err) => console.error("save report text failed", err) });
        if (save.joinGuild) guildChanges.member.mutate(save.joinGuild, { onError: () => toast.error(save.joinGuildError) });
        toast.success(save.saved.title, { description: save.saved.description });
        onDone();
        if (!stay) navigate(save.href);
      },
      onError: (err) => {
        console.error("save profile failed", err);
        setError(saveError(err));
      },
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="profile-name">Name</Label>
        <Input id="profile-name" value={name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" placeholder="Start typing to search Entra ID" />
        {term.length >= 3 && !exactPick && (matches.data?.length ?? 0) > 0 && (
          <ul className="mt-1 space-y-1" aria-label="Matches in Entra ID">
            {matches.data!.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => set({ name: m.displayName })}
                  className="flex w-full items-center gap-3 rounded-md border bg-card px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Avatar name={m.displayName} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.displayName}</span>
                    {m.jobTitle && <span className="block truncate text-xs text-muted-foreground">{m.jobTitle}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {existing && <p className="text-xs font-medium">This replaces {existing}'s current profile.</p>}
      </div>
      <div className="space-y-2">
        <span className="text-sm font-medium" id="report-label">
          Gallup report
        </span>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf,image/png,image/jpeg,.png,.jpg,.jpeg"
          className="sr-only"
          tabIndex={-1}
          aria-labelledby="report-label"
          onChange={onFile}
        />
        {report ? (
          <div className="flex items-center gap-3 rounded-md border bg-card px-3 py-2">
            <FileText aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{report.fileName}</span>
              <span className="block text-xs text-muted-foreground">{view.reportSummary}</span>
            </span>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove imported report" onClick={() => setDraft(removeReport)}>
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="w-full" disabled={reading} onClick={() => fileRef.current?.click()}>
            <FileUp aria-hidden="true" className="size-4" />
            {reading ? "Reading report…" : "Import Gallup PDF (Top 5 or All 34)"}
          </Button>
        )}
        {reading && (
          <p role="status" className="sr-only">
            Reading the report
          </p>
        )}
        {issue && view.issue && (
          <div role="alert" className={`space-y-2 rounded-md border p-2 text-sm ${view.issue.tone === "failed" ? "border-destructive/40 bg-destructive/10" : "border-amber-500/50 bg-amber-500/10"}`}>
            {view.issue.messages.map((m) => (
              <p key={m.key}>{m.text}</p>
            ))}
            <div className="flex flex-wrap gap-2">
              {view.issue.alternatives && (
                <>
                  {view.issue.askGestalt && (
                    <Button type="button" size="sm" className="h-7" onClick={() => { onDone(); openAgent(imageAsk()); }}>
                      <Bot aria-hidden="true" className="size-4" />
                      Ask Gestalt
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => { setDraft(pasteInstead); document.getElementById("profile-themes")?.focus(); }}>
                    Paste the ranked list
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setDraft(enterByHand)}>
                    <ListOrdered aria-hidden="true" className="size-4" />
                    Enter the order by hand
                  </Button>
                </>
              )}
              <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => void copyDetails(issue)}>
                <ClipboardCopy aria-hidden="true" className="size-4" />
                Copy details
              </Button>
            </div>
            {details && (
              <div className="space-y-1">
                <Label htmlFor="import-details" className="text-xs font-normal">
                  Select and copy these details. They hold file facts only, nothing personal and nothing from the report.
                </Label>
                <Textarea id="import-details" readOnly rows={6} value={details} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              </div>
            )}
          </div>
        )}
        {slots && (
          <div className="space-y-2 rounded-md border p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Fix the order</span>
              <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setDraft(cancelSlots)} hidden={Boolean(report)}>
                Cancel
              </Button>
            </div>
            <RankFixer slots={slots} onChange={(s) => set({ slots: s })} />
          </div>
        )}
      </div>
      {view.showTyping && (
        <div className="space-y-1.5">
          <Label htmlFor="profile-themes">Or type or paste themes in rank order</Label>
          <Textarea
            id="profile-themes"
            rows={4}
            value={text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="Achiever, Relator, Focus, Learner, Arranger"
            aria-describedby="profile-preview profile-typed-check"
          />
          {pasted && view.pastedPartial && (
            <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
              {view.pastedPartial}
              <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setDraft(placeTheRest)}>
                Place the rest
              </Button>
            </p>
          )}
          {(typed.unknown.length > 0 || typed.duplicates.length > 0) && (
            <div id="profile-typed-check" role="status" className="space-y-1.5 rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-sm">
              {typed.unknown.map((u) => (
                <p key={u.token} className="flex flex-wrap items-center gap-2">
                  <span>
                    <span className="font-semibold">"{u.token}"</span> isn't a CliftonStrengths theme
                    {u.suggestion ? `. Did you mean ${u.suggestion}?` : ", so it was left out."}
                  </span>
                  {u.suggestion && (
                    <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setDraft((d) => ({ ...d, text: replaceToken(d.text, u.token, u.suggestion!) }))}>
                      Use {u.suggestion}
                    </Button>
                  )}
                </p>
              ))}
              {typed.duplicates.length > 0 && (
                <p>
                  Listed more than once: {[...new Set(typed.duplicates)].join(", ")}. Only the first counts toward the ranking.
                </p>
              )}
            </div>
          )}
        </div>
      )}
      <section id="profile-preview" aria-live="polite" className="rounded-lg border bg-muted/40 p-3">
        {themes.length === 0 ? (
          <p className="text-sm">{view.empty}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">
                {themes.length} {themes.length === 1 ? "theme" : "themes"} found · dominant domain:
              </span>
              {dominant.map((d) => (
                <DomainBadge key={d} domain={d} />
              ))}
            </div>
            <ol className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
              {themes.slice(0, 10).map((t) => (
                <li key={t.theme} className="flex items-center gap-1.5">
                  <RankChip rank={t.rank} domain={t.domain} className="size-6" />
                  {t.theme}
                </li>
              ))}
              {themes.length > 10 && <li className="text-muted-foreground">+{themes.length - 10} more</li>}
            </ol>
          </>
        )}
      </section>
      <div className="flex items-start gap-2">
        <Checkbox id="profile-consent" checked={consent} onCheckedChange={(v) => set({ consent: v === true })} className="mt-0.5" />
        <Label htmlFor="profile-consent" className="font-normal leading-snug">
          {view.consentLabel}
        </Label>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={upsert.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={!canSave}>
          {upsert.isPending ? "Saving…" : (submitLabel ?? view.saveLabel)}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Add (or update) a strengths profile in the roster file, like the agent's extract skill. */
export function AddProfileButton({
  defaultName = "",
  label = fill("Add {crawler}"),
  variant = "outline",
  size,
  ariaLabel,
}: {
  defaultName?: string;
  label?: string;
  variant?: "outline" | "default" | "ghost" | "secondary";
  size?: "sm" | "default";
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        aria-label={ariaLabel}
        onClick={() => {
          setSession((s) => s + 1);
          setOpen(true);
        }}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{fill("Add {crawler:a}")}</DialogTitle>
            <DialogDescription>{fill("Saved to the {party} roster in your OneDrive")}</DialogDescription>
          </DialogHeader>
          <ProfileForm key={session} defaultName={defaultName} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
