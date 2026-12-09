import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, FolderOpen, Loader2, Plus, Save, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/use-confirm";
import { useOpenCompanyFile, useRecordedCompanyLocation, useSaveCompanyFile } from "@/hooks/use-company";
import { readCompanyFile, type CompanyFile } from "@/lib/company-model";
import type { CircleData, CompanyModelData, ManagerExpectationData, PrincipleData, ProficiencyData } from "@/lib/company-model";
import type { CompanyLocation } from "@/lib/company-store";
import { CompanyDraftCopilot } from "@/components/strengths/company-draft-copilot";
import { productName, word } from "@/lib/skin";
import { PLAIN, SKINS } from "@/lib/skins";

// The Company admin's editor for the company file: open it from its SharePoint location, edit Principles,
// Proficiencies, Themes, the optional parts and the allowed Skins, see every problem in plain words as
// they type, and save it back. The problems are the ones every Manager's app finds on load: the editor
// runs the same reader (readCompanyFile), and saveCompanyFile runs it again before writing. Ids are made
// here and never shown. All file text is untrusted and rendered as text.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const parseThemes = (s: string) => s.split(",").map((t) => t.trim()).filter(Boolean);

/** A fresh id for a new part: `<prefix>-<n>`, unused by any id of its kind. */
function freshId(prefix: string, taken: unknown[]): string {
  const ids = new Set(taken.map((x) => (isObj(x) ? x.id : undefined)));
  let n = taken.length + 1;
  while (ids.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}


function Field({ label, value, onChange, long, hint }: { label: string; value: unknown; onChange: (v: string) => void; long?: boolean; hint?: string }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {long ? (
        <Textarea id={id} rows={2} value={str(value)} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
      ) : (
        <Input id={id} value={str(value)} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Themes as text, separated by commas. Each list keeps its own text while it's typed; a wrong Theme shows as a problem. */
function ThemesField({ value, onChange }: { value: unknown; onChange: (v: string[]) => void }) {
  const id = useId();
  const [text, setText] = useState(() => arr<unknown>(value).map(String).join(", "));
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>Themes</Label>
      <Input
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseThemes(e.target.value));
        }}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        CliftonStrengths Themes that tend to carry it, separated by commas, spelled as Gallup spells them.
      </p>
    </div>
  );
}

/** A part of the file in its own box: a fieldset, so its legend names the group. */
function Part({ legend, name, actions, children }: { legend: string; name?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border bg-card p-4">
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-hidden="true" className="min-w-0 text-sm font-semibold">
          {legend}
          {name && <span className="ml-2 font-normal break-words text-muted-foreground">{name}</span>}
        </p>
        {actions && <div className="flex flex-wrap gap-1">{actions}</div>}
      </div>
      {children}
    </fieldset>
  );
}

function IconButton({ label, icon: Icon, onClick, disabled }: { label: string; icon: typeof Trash2; onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden="true" className="size-4" />
    </Button>
  );
}

/** A Skin the Skins section lists: its id, and the name it's shown by. */
type SkinOption = { id: string; name: string };

/**
 * The Skins a company file may allow or leave out: every built-in Skin but the plain one, which is always
 * allowed, in the registry's order, then the file's own (`skins`), each listed once by its id. A Skin of the
 * file's own is listed even while it has problems (the problems box says what); its name is file text.
 */
function allowableSkins(draft: Obj): SkinOption[] {
  const options: SkinOption[] = SKINS.filter((s) => s !== PLAIN).map((s) => ({ id: s.id, name: s.name }));
  for (const s of arr<unknown>(draft.skins)) {
    if (!isObj(s) || typeof s.id !== "string" || !s.id.trim() || options.some((o) => o.id === s.id) || s.id === PLAIN.id) continue;
    options.push({ id: s.id, name: str(s.name).trim() || s.id });
  }
  return options;
}

/** The optional parts a company may leave out, each with what an empty one starts as. */
const OPTIONAL = [
  { key: "managerExpectations", title: "Manager expectations", what: "What the company expects a Manager to do each week; the frame for Lead this week." },
  { key: "performanceConversation", title: "Performance conversation", what: "The company's performance conversation, how often it happens, and the weeks of prep before it." },
  { key: "circlesOfImpact", title: "Circles of impact", what: "The company's ways of sorting impact, for recognition and Performance conversation prep." },
  { key: "supportReferral", title: "Support referral", what: "The program a Manager points someone to when they need support." },
  { key: "cultureAndValues", title: "Culture and values", what: "The lenses decision checks draw on." },
] as const;
type OptionalKey = (typeof OPTIONAL)[number]["key"];

function emptyPart(key: OptionalKey): unknown {
  if (key === "managerExpectations") return [emptyExpectation([])];
  if (key === "performanceConversation") return { name: "", season: "", seasonWeeks: 6, perYear: 2 };
  if (key === "circlesOfImpact") {
    const c = emptyCircle([]);
    return { circles: [c], mentoring: c.id };
  }
  if (key === "supportReferral") return { program: "", line: "" };
  return { lenses: [{ label: "", text: "" }] };
}
const emptyExpectation = (taken: unknown[]): ManagerExpectationData => ({ id: freshId("expectation", taken), label: "", practices: [{ label: "", how: "" }], themes: [], plan: "", check: "" });
const emptyCircle = (taken: unknown[]): CircleData => ({ id: freshId("circle", taken), game: "", label: "", hint: "", focus: "own", themes: [] });

export function CompanyFileEditor() {
  const recorded = useRecordedCompanyLocation();
  const opening = useOpenCompanyFile();
  const saving = useSaveCompanyFile();
  const busy = opening.isPending || saving.isPending;
  const confirm = useConfirm();
  const [site, setSite] = useState<string | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [opened, setOpened] = useState<CompanyLocation | null>(null);
  const [draft, setDraft] = useState<CompanyFile | null>(null);
  const [dirty, setDirty] = useState(false);
  const [openProblem, setOpenProblem] = useState("");
  const [saveNote, setSaveNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Bumped whenever a file or a draft opens, so every field starts from what it holds.
  const [generation, setGeneration] = useState(0);
  const siteValue = site ?? recorded.data?.site ?? "";
  const pathValue = path ?? recorded.data?.path ?? "";
  // The same check every Manager's app runs when it loads the file.
  const problems = useMemo(() => {
    if (!draft) return [];
    const read = readCompanyFile(draft);
    return read.ok ? [] : read.problems;
  }, [draft]);

  const edit = (change: (d: CompanyFile) => void) => {
    setSaveNote(null);
    setDirty(true);
    setDraft((d) => {
      if (!d) return d;
      const next = structuredClone(d);
      if (!isObj(next.model)) next.model = { principles: [] };
      change(next);
      return next;
    });
  };

  const open = async (e: FormEvent) => {
    e.preventDefault();
    if (dirty && !(await confirm({ title: "Open the file again?", description: "Your changes that aren't saved will be lost.", confirmLabel: "Open", destructive: true }))) return;
    const location = { site: siteValue.trim(), path: pathValue.trim() };
    setOpenProblem("");
    setSaveNote(null);
    opening.mutate(location, {
      onSuccess: (res) => {
        if (res.status === "unavailable") return setOpenProblem(res.problem);
        setDraft(res.draft);
        setOpened(location);
        setDirty(false);
        setGeneration((g) => g + 1);
      },
      onError: () => setOpenProblem(`${productName()} couldn't reach SharePoint to open the company file. Try again in a moment.`),
    });
  };

  /** Opens Copilot's draft for review. It isn't saved anywhere yet: saving writes it to the location above. */
  const takeDraft = async (next: CompanyFile): Promise<boolean> => {
    if (dirty && !(await confirm({ title: "Open Copilot's draft?", description: "Your changes that aren't saved will be lost.", confirmLabel: "Open the draft", destructive: true }))) return false;
    setDraft(next);
    setOpened(null);
    setDirty(true);
    setSaveNote(null);
    setGeneration((g) => g + 1);
    return true;
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    // A file opened from SharePoint goes back where it came from; Copilot's draft goes to the location above.
    const target = opened ?? (siteValue.trim() && pathValue.trim() ? { site: siteValue.trim(), path: pathValue.trim() } : null);
    if (!target) return setSaveNote({ ok: false, text: `Give the site link and file path above, so ${productName()} knows where to save it. Nothing was saved.` });
    saving.mutate(
      { location: target, file: draft },
      {
        onSuccess: (res) => {
          if (res.saved) {
            setOpened(target);
            setDirty(false);
            setSaveNote({ ok: true, text: "Saved. Managers' apps use it from their next start." });
          } else setSaveNote({ ok: false, text: problems.length ? "Fix the problems listed before saving. Nothing was saved." : res.problems.join(" ") });
        },
        onError: () => setSaveNote({ ok: false, text: `${productName()} couldn't reach SharePoint to save the company file. Nothing was saved. Try again in a moment.` }),
      },
    );
  };

  const m = draft && isObj(draft.model) ? (draft.model as CompanyModelData) : null;
  const principles = arr<PrincipleData>(m?.principles);
  const allProficiencies = principles.flatMap((p) => (isObj(p) ? arr<ProficiencyData>(p.proficiencies) : []));
  const removeFromCallsOn = (d: CompanyFile, ids: string[]) => {
    if (!isObj(d.model.callsOn)) return;
    for (const k of Object.keys(d.model.callsOn)) d.model.callsOn[k] = arr<string>(d.model.callsOn[k]).filter((x) => !ids.includes(x));
  };
  const crawler = word("crawler", { lower: true });
  const party = word("party", { lower: true });
  const allowable = draft ? allowableSkins(draft as unknown as Obj) : [];
  /** What the default can be: the allowed Skins listed above, then the plain Skin. */
  const defaults = [...allowable.filter((s) => arr<string>(draft?.allowedSkins).includes(s.id)), { id: PLAIN.id, name: PLAIN.name }];
  const ownSkins = allowable.some((o) => !SKINS.some((s) => s.id === o.id));

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-xl font-black tracking-[0.12em] uppercase">Company file</h1>
        <p className="text-sm text-muted-foreground">
          For your Company admin. The company file holds your company's leadership model and the Skins its Managers may use. Open it from its SharePoint location, edit it, and save
          it back: every Manager's app reads it at its next start. Or have Copilot draft it from your own leadership documents, and review the draft here. A file with problems is
          never saved.
        </p>
      </div>

      <form aria-label="Where the company file is" onSubmit={(e) => void open(e)} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="company-file-site">Site link</Label>
          <Input id="company-file-site" value={siteValue} onChange={(e) => setSite(e.target.value)} placeholder="https://contoso.sharepoint.com/sites/..." />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="company-file-path">File path</Label>
          <Input id="company-file-path" value={pathValue} onChange={(e) => setPath(e.target.value)} placeholder="/Shared Documents/company.json" />
        </div>
        <Button type="submit" disabled={busy || !siteValue.trim() || !pathValue.trim()}>
          {opening.isPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <FolderOpen aria-hidden="true" className="size-4" />}
          Open company file
        </Button>
        {openProblem && (
          <p role="alert" className="text-sm text-amber-300 sm:col-span-3">
            {openProblem}
          </p>
        )}
      </form>

      <CompanyDraftCopilot onDraft={takeDraft} />

      {draft && m && (
        <form key={generation} aria-label="Company file" onSubmit={(e) => void save(e)} className="space-y-8">
          <div role="status" aria-live="polite" className="rounded-lg border p-4 text-sm">
            {problems.length ? (
              <>
                <p className="flex items-start gap-2 font-medium">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-300" />
                  {problems.length === 1 ? "One problem to fix before saving:" : `${problems.length} problems to fix before saving:`}
                </p>
                <ul aria-label="Problems in the company file" className="mt-2 list-disc space-y-1 pl-10 break-words">
                  {problems.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-primary" />
                No problems. Managers' apps can start from this file.
              </p>
            )}
          </div>

          <section aria-labelledby="cf-skins" className="space-y-3">
            <h2 id="cf-skins" className="text-lg font-semibold tracking-tight">
              Skins
            </h2>
            <p className="text-sm text-muted-foreground">
              Which Skins your Managers may pick, and the one they start with. {PLAIN.name} is always allowed.
              {ownSkins && " Your company's own Skins, written into the file's \"skins\", follow the app's."}
            </p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {allowable.map((s, i) => {
                const on = arr<string>(draft.allowedSkins).includes(s.id);
                return (
                  <span key={s.id} className="flex min-w-0 items-center gap-2">
                    <Checkbox
                      id={`cf-skin-${i}`}
                      checked={on}
                      onCheckedChange={(c) =>
                        edit((d) => {
                          const list = arr<string>(d.allowedSkins).filter((x) => x !== s.id);
                          d.allowedSkins = c === true ? [...list, s.id] : list;
                          if (c !== true && d.defaultSkin === s.id) d.defaultSkin = PLAIN.id;
                        })
                      }
                    />
                    <Label htmlFor={`cf-skin-${i}`} className="min-w-0 font-normal break-words">
                      {s.name}
                    </Label>
                  </span>
                );
              })}
              <span className="flex items-center gap-2">
                <Checkbox id={`cf-skin-${PLAIN.id}`} checked disabled />
                <Label htmlFor={`cf-skin-${PLAIN.id}`} className="font-normal">
                  {PLAIN.name} (always allowed)
                </Label>
              </span>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cf-default-skin">Default Skin</Label>
              <NativeSelect id="cf-default-skin" value={str(draft.defaultSkin)} onChange={(e) => edit((d) => void (d.defaultSkin = e.target.value))}>
                {defaults.map((s) => (
                  <NativeSelectOption key={s.id} value={s.id}>
                    {s.name}
                  </NativeSelectOption>
                ))}
                {/* A default the file names that isn't on offer (the reader lists it as a problem): shown, never silently swapped. */}
                {!defaults.some((s) => s.id === draft.defaultSkin) && <NativeSelectOption value={str(draft.defaultSkin)}>Another Skin</NativeSelectOption>}
              </NativeSelect>
            </div>
          </section>

          <section aria-labelledby="cf-principles" className="space-y-3">
            <h2 id="cf-principles" className="text-lg font-semibold tracking-tight">
              {word("principle", { many: true })} and {word("proficiency", { many: true }).toLowerCase()}
            </h2>
            <p className="text-sm text-muted-foreground">
              In the order Managers see them. A Principle with no Proficiencies names its own Themes; one with Proficiencies names Themes on each of them.
            </p>
            {principles.map((p, i) => {
              if (!isObj(p)) return null;
              const profs = arr<ProficiencyData>(p.proficiencies);
              const at = (d: CompanyFile) => d.model.principles[i];
              return (
                <Part
                  key={`${i}:${str(p.id)}`}
                  legend={`Principle ${i + 1}`}
                  name={str(p.label)}
                  actions={
                    <>
                      <IconButton label={`Move Principle ${i + 1} up`} icon={ArrowUp} disabled={i === 0} onClick={() => edit((d) => d.model.principles.splice(i - 1, 0, ...d.model.principles.splice(i, 1)))} />
                      <IconButton
                        label={`Move Principle ${i + 1} down`}
                        icon={ArrowDown}
                        disabled={i === principles.length - 1}
                        onClick={() => edit((d) => d.model.principles.splice(i + 1, 0, ...d.model.principles.splice(i, 1)))}
                      />
                      <IconButton
                        label={`Remove Principle ${i + 1}`}
                        icon={Trash2}
                        onClick={() =>
                          void confirm({ title: `Remove Principle ${i + 1}?`, description: "Its Proficiencies go with it. Managers' saved data keeps what it holds.", confirmLabel: "Remove", destructive: true }).then(
                            (yes) =>
                              yes &&
                              edit((d) => {
                                removeFromCallsOn(d, profs.map((x) => str(x?.id)));
                                d.model.principles.splice(i, 1);
                              }),
                          )
                        }
                      />
                    </>
                  }
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Name" value={p.label} onChange={(v) => edit((d) => void (at(d).label = v))} />
                    <Field label="Weekly self-check" value={p.check} onChange={(v) => edit((d) => void (at(d).check = v))} hint="The question a Manager asks themselves each week." />
                    <Field label={`How a Manager lights it up when the ${party} carries it least`} long value={p.light} onChange={(v) => edit((d) => void (at(d).light = v))} />
                    <Field label={`A stretch for a ${crawler} who brings it`} long value={p.personAsk} onChange={(v) => edit((d) => void (at(d).personAsk = v))} />
                  </div>
                  {!profs.length && <ThemesField value={p.themes} onChange={(v) => edit((d) => void (at(d).themes = v))} />}
                  {profs.map((x, j) => {
                    if (!isObj(x)) return null;
                    const px = (d: CompanyFile) => d.model.principles[i].proficiencies![j];
                    return (
                      <Part
                        key={`${j}:${str(x.id)}`}
                        legend={`Proficiency ${j + 1}`}
                        name={str(x.label)}
                        actions={
                          <IconButton
                            label={`Remove Proficiency ${j + 1} of Principle ${i + 1}`}
                            icon={Trash2}
                            onClick={() =>
                              edit((d) => {
                                removeFromCallsOn(d, [str(x.id)]);
                                at(d).proficiencies!.splice(j, 1);
                                if (!at(d).proficiencies!.length) delete at(d).proficiencies;
                              })
                            }
                          />
                        }
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Name" value={x.label} onChange={(v) => edit((d) => void (px(d).label = v))} />
                          <ThemesField value={x.themes} onChange={(v) => edit((d) => void (px(d).themes = v))} />
                          <Field label="What it looks like day to day" long value={x.how} onChange={(v) => edit((d) => void (px(d).how = v))} />
                          <Field label="A stretch for someone who carries it naturally" long value={x.ask} onChange={(v) => edit((d) => void (px(d).ask = v))} />
                          <Field label={`A ${party} habit when no one carries it naturally`} long value={x.habit} onChange={(v) => edit((d) => void (px(d).habit = v))} />
                        </div>
                      </Part>
                    );
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      edit((d) => {
                        const own = arr<string>(at(d).themes);
                        const list = arr<ProficiencyData>(at(d).proficiencies);
                        // A flat Principle's Themes move to its first Proficiency: Themes sit on one level only.
                        list.push({ id: freshId("proficiency", allProficiencies), label: "", how: "", themes: list.length ? [] : own, ask: "", habit: "" });
                        at(d).proficiencies = list;
                        delete at(d).themes;
                      })
                    }
                  >
                    <Plus aria-hidden="true" className="size-4" /> Add a Proficiency to Principle {i + 1}
                  </Button>
                </Part>
              );
            })}
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                edit((d) => {
                  d.model.principles = [...arr<PrincipleData>(d.model.principles), { id: freshId("principle", principles), label: "", light: "", personAsk: "", check: "", themes: [] }];
                })
              }
            >
              <Plus aria-hidden="true" className="size-4" /> Add a Principle
            </Button>
          </section>

          <section aria-labelledby="cf-optional" className="space-y-3">
            <h2 id="cf-optional" className="text-lg font-semibold tracking-tight">
              Optional parts
            </h2>
            <p className="text-sm text-muted-foreground">Leave out any part your company doesn't have. Managers then see nothing for it.</p>
            {OPTIONAL.map(({ key, title, what }) => {
              const present = m[key] !== undefined;
              return (
                <Part
                  key={key}
                  legend={title}
                  actions={
                    <span className="flex items-center gap-2">
                      <Switch
                        id={`cf-${key}`}
                        checked={present}
                        onCheckedChange={(on) => {
                          if (on) return edit((d) => void ((d.model as unknown as Obj)[key] = emptyPart(key)));
                          void confirm({ title: `Leave out ${title}?`, description: "What it holds is removed from the file when you save.", confirmLabel: "Leave out", destructive: true }).then(
                            (yes) => yes && edit((d) => void delete (d.model as unknown as Obj)[key]),
                          );
                        }}
                      />
                      <Label htmlFor={`cf-${key}`} className="font-normal">
                        Include {title}
                      </Label>
                    </span>
                  }
                >
                  <p className="text-sm text-muted-foreground">{what}</p>
                  {present && <OptionalPart k={key} m={m} edit={edit} />}
                </Part>
              );
            })}
          </section>

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t bg-background py-3">
            <Button type="submit" disabled={busy}>
              {saving.isPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
              Save to SharePoint
            </Button>
            {saveNote && (
              <p role={saveNote.ok ? "status" : "alert"} className={saveNote.ok ? "text-sm text-primary" : "text-sm text-amber-300"}>
                {saveNote.text}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

/** The fields of one optional part that's present. */
function OptionalPart({ k, m, edit }: { k: OptionalKey; m: CompanyModelData; edit: (change: (d: CompanyFile) => void) => void }) {
  const model = (d: CompanyFile) => d.model;
  if (k === "performanceConversation") {
    const pc = isObj(m.performanceConversation) ? m.performanceConversation : ({} as Obj);
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Its name" value={pc.name} onChange={(v) => edit((d) => void (model(d).performanceConversation!.name = v))} />
        <OftenField value={pc.perYear} onChange={(v) => edit((d) => void (model(d).performanceConversation!.perYear = v))} />
        <Field label="The name of the weeks before it" value={pc.season} onChange={(v) => edit((d) => void (model(d).performanceConversation!.season = v))} />
        <WeeksField value={pc.seasonWeeks} onChange={(v) => edit((d) => void (model(d).performanceConversation!.seasonWeeks = v))} />
      </div>
    );
  }
  if (k === "supportReferral") {
    const sr = isObj(m.supportReferral) ? m.supportReferral : ({} as Obj);
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="The program's name" value={sr.program} onChange={(v) => edit((d) => void (model(d).supportReferral!.program = v))} />
        <Field label="What a Manager says to point someone to it" long value={sr.line} onChange={(v) => edit((d) => void (model(d).supportReferral!.line = v))} />
      </div>
    );
  }
  if (k === "cultureAndValues") {
    const lenses = arr<Obj>(isObj(m.cultureAndValues) ? m.cultureAndValues.lenses : undefined);
    const ls = (d: CompanyFile) => model(d).cultureAndValues!.lenses;
    return (
      <div className="space-y-3">
        {lenses.map((l, i) => (
          <Part key={i} legend={`Lens ${i + 1}`} name={str(l?.label)} actions={<IconButton label={`Remove lens ${i + 1}`} icon={Trash2} onClick={() => edit((d) => void ls(d).splice(i, 1))} />}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" value={l?.label} onChange={(v) => edit((d) => void (ls(d)[i].label = v))} />
              <Field label="The question it asks of a decision" long value={l?.text} onChange={(v) => edit((d) => void (ls(d)[i].text = v))} />
            </div>
          </Part>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => edit((d) => void (model(d).cultureAndValues!.lenses = [...arr<{ label: string; text: string }>(ls(d)), { label: "", text: "" }]))}>
          <Plus aria-hidden="true" className="size-4" /> Add a lens
        </Button>
      </div>
    );
  }
  if (k === "circlesOfImpact") {
    const ci = isObj(m.circlesOfImpact) ? m.circlesOfImpact : ({} as Obj);
    const circles = arr<CircleData>(ci.circles);
    const cs = (d: CompanyFile) => model(d).circlesOfImpact!.circles;
    return (
      <div className="space-y-3">
        {circles.map((c, i) =>
          isObj(c) ? (
            <Part
              key={`${i}:${str(c.id)}`}
              legend={`Circle ${i + 1}`}
              name={str(c.game)}
              actions={<IconButton label={`Remove circle ${i + 1}`} icon={Trash2} onClick={() => edit((d) => void cs(d).splice(i, 1))} />}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Short name" value={c.game} onChange={(v) => edit((d) => void (cs(d)[i].game = v))} />
                <Field label="What it means at work" value={c.label} onChange={(v) => edit((d) => void (cs(d)[i].label = v))} />
                <Field label="What to look for" long value={c.hint} onChange={(v) => edit((d) => void (cs(d)[i].hint = v))} />
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`cf-circle-focus-${i}`}>What prep asks about</Label>
                  <NativeSelect id={`cf-circle-focus-${i}`} value={str(c.focus)} onChange={(e) => edit((d) => void (cs(d)[i].focus = e.target.value as CircleData["focus"]))}>
                    <NativeSelectOption value="own">Their own results</NativeSelectOption>
                    <NativeSelectOption value="others">Helping others succeed</NativeSelectOption>
                    <NativeSelectOption value="reuse">Building on others' work</NativeSelectOption>
                  </NativeSelect>
                </div>
                <ThemesField value={c.themes} onChange={(v) => edit((d) => void (cs(d)[i].themes = v))} />
              </div>
            </Part>
          ) : null,
        )}
        <Button type="button" variant="outline" size="sm" onClick={() => edit((d) => void (model(d).circlesOfImpact!.circles = [...arr<CircleData>(cs(d)), emptyCircle(arr(cs(d)))]))}>
          <Plus aria-hidden="true" className="size-4" /> Add a circle
        </Button>
        <div className="space-y-1">
          <Label htmlFor="cf-mentoring">Mentoring always falls into</Label>
          <NativeSelect id="cf-mentoring" value={str(ci.mentoring)} onChange={(e) => edit((d) => void (model(d).circlesOfImpact!.mentoring = e.target.value))}>
            {!circles.some((c) => isObj(c) && c.id === ci.mentoring) && <NativeSelectOption value={str(ci.mentoring)}>Choose a circle</NativeSelectOption>}
            {circles.map((c, i) =>
              isObj(c) ? (
                <NativeSelectOption key={`${i}:${str(c.id)}`} value={str(c.id)}>
                  {str(c.game) || `Circle ${i + 1}`}
                </NativeSelectOption>
              ) : null,
            )}
          </NativeSelect>
        </div>
      </div>
    );
  }
  // Manager expectations.
  const list = arr<ManagerExpectationData>(m.managerExpectations);
  const xs = (d: CompanyFile) => model(d).managerExpectations!;
  return (
    <div className="space-y-3">
      {list.map((x, i) =>
        isObj(x) ? (
          <Part
            key={`${i}:${str(x.id)}`}
            legend={`Expectation ${i + 1}`}
            name={str(x.label)}
            actions={<IconButton label={`Remove expectation ${i + 1}`} icon={Trash2} onClick={() => edit((d) => void xs(d).splice(i, 1))} />}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" value={x.label} onChange={(v) => edit((d) => void (xs(d)[i].label = v))} />
              <ThemesField value={x.themes} onChange={(v) => edit((d) => void (xs(d)[i].themes = v))} />
              <Field label="A habit for a Manager it doesn't come naturally to" long value={x.plan} onChange={(v) => edit((d) => void (xs(d)[i].plan = v))} />
              <Field label="Weekly self-check" long value={x.check} onChange={(v) => edit((d) => void (xs(d)[i].check = v))} />
            </div>
            {arr<Obj>(x.practices).map((pr, j) => (
              <div key={j} className="grid gap-3 border-t pt-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
                <Field label={`Practice ${j + 1}`} value={pr?.label} onChange={(v) => edit((d) => void (xs(d)[i].practices[j].label = v))} />
                <Field label={`How, for practice ${j + 1}`} value={pr?.how} onChange={(v) => edit((d) => void (xs(d)[i].practices[j].how = v))} />
                <IconButton label={`Remove practice ${j + 1} of expectation ${i + 1}`} icon={Trash2} onClick={() => edit((d) => void xs(d)[i].practices.splice(j, 1))} />
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => edit((d) => void (xs(d)[i].practices = [...arr<{ label: string; how: string }>(xs(d)[i].practices), { label: "", how: "" }]))}>
              <Plus aria-hidden="true" className="size-4" /> Add a practice
            </Button>
          </Part>
        ) : null,
      )}
      <Button type="button" variant="outline" size="sm" onClick={() => edit((d) => void (model(d).managerExpectations = [...arr<ManagerExpectationData>(xs(d)), emptyExpectation(arr(xs(d)))]))}>
        <Plus aria-hidden="true" className="size-4" /> Add an expectation
      </Button>
    </div>
  );
}

/** Weeks as a whole number; anything else stays as typed, so the problem shows. */
/** How often the Performance conversation happens, as the format's times a year. */
const OFTEN = [
  { perYear: 1, label: "Once a year" },
  { perYear: 2, label: "Twice a year" },
  { perYear: 3, label: "Three times a year" },
  { perYear: 4, label: "Every quarter" },
  { perYear: 6, label: "Every two months" },
  { perYear: 12, label: "Every month" },
];

function OftenField({ value, onChange }: { value: unknown; onChange: (v: number) => void }) {
  const id = useId();
  const known = OFTEN.some((o) => o.perYear === value);
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>How often</Label>
      <NativeSelect id={id} value={known ? String(value) : ""} onChange={(e) => onChange(Number(e.target.value))}>
        {!known && <NativeSelectOption value="">Choose how often</NativeSelectOption>}
        {OFTEN.map((o) => (
          <NativeSelectOption key={o.perYear} value={String(o.perYear)}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function WeeksField({ value, onChange }: { value: unknown; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>Weeks of prep</Label>
      <Input id={id} type="number" min={1} max={26} step={1} value={typeof value === "number" && Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} />
    </div>
  );
}
