import { useState } from "react";
import { CheckCircle2, ClipboardCopy, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useBossSettings } from "@/hooks/use-boss";
import { checkList, findWorkbook, checkWorkbook, LIST_COLUMNS, LIST_OPTIONAL, siteUrl, SourceError } from "@/lib/boss-sources";
import { ALL_THEMES, themeLabel } from "@/lib/boss-engine";
import { w } from "@/lib/boss-words";
import { productName } from "@/lib/skin";

const CONFIRMS = [
  { id: "read-own", text: 'In List settings → Advanced settings, "Read access" is set to "Read items that were created by the user".' },
  { id: "edit-own", text: '"Create and Edit access" is set to "Create items and edit items that were created by the user".' },
  { id: "contribute", text: "The list stops inheriting permissions, and voters have Contribute, not Edit, because Edit would let them change list settings." },
  { id: "owner", text: "Only the user is an owner." },
];

const policyNote = () => `Your organization doesn't let apps create sites or lists, change list settings or set permissions, so you set the list up yourself. ${productName()} checks what it can read.`;
const OPTIONS_TEXT = [...ALL_THEMES].sort((a, b) => a.localeCompare(b)).map(themeLabel).join("\n");

/** Guided setup for a Loadouts list the manager owns. */
export function ListSetup() {
  const { boss, save } = useBossSettings();
  const cur = boss.source?.kind === "list" ? boss.source : null;
  const [site, setSite] = useState(cur?.site ?? "");
  // wording-ok: the SharePoint list's default name, which the manager creates by this name
  const [list, setList] = useState(cur?.list ?? "Loadouts");
  const [confirmed, setConfirmed] = useState<string[]>(cur?.confirmed ?? []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const check = async () => {
    setProblem("");
    setNote("");
    const url = siteUrl(site);
    if (!url) return setProblem("Paste the site's link, like https://contoso.sharepoint.com/sites/your-site.");
    setBusy(true);
    try {
      const r = await checkList(url, list.trim());
      if (r.missing.length) return setProblem(`The list is missing these columns (use these exact names): ${r.missing.join(", ")}.`);
      if (r.empty) setNote(`The list is empty, so ${productName()} can't check its columns yet. Add one test vote, then check again (you can delete it after).`);
      if (confirmed.length < CONFIRMS.length) return setProblem(`Confirm each setting ${productName()} can't read.`);
      await save({ source: { kind: "list", site: url, list: list.trim(), confirmed } });
      toast.success(`Your "${list.trim()}" list is ready for ${w("bossRoom", true)}.`);
    } catch (e) {
      setProblem(e instanceof SourceError ? `${e.connection}: ${e.message}` : "SharePoint didn't respond. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">{policyNote()}</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          {/* wording-ok: the list's name, which the check looks for */}
          On a SharePoint site you own, create a list named "Loadouts" with these columns: {LIST_COLUMNS.first}, {LIST_COLUMNS.second} and {LIST_COLUMNS.third} (Choice, required, with the 34 options like "{themeLabel(ALL_THEMES[0])}"), {LIST_COLUMNS.why} (single line of text, required), {LIST_COLUMNS.want} (number 1–5), {LIST_COLUMNS.most} and {LIST_COLUMNS.least} (Choice: A, B, C, D). Optional: {LIST_OPTIONAL.next} (Choice: the four domains), {LIST_OPTIONAL.sure} (number 1–5), {LIST_OPTIONAL.useful} (Choice, the 34 options) and {LIST_OPTIONAL.change} (single line of text).
          <div>
            <Button
              size="sm"
              variant="ghost"
              className="mt-1"
              onClick={() => {
                void navigator.clipboard
                  .writeText(OPTIONS_TEXT)
                  .then(() => toast.success("The 34 options copied."))
                  .catch(() => toast.error("Couldn't copy. Select the options and copy them instead."));
              }}
            >
              <ClipboardCopy aria-hidden="true" className="size-4" /> Copy the 34 options
            </Button>
          </div>
        </li>
        <li>Turn on "see only your own items" for reading and editing (List settings → Advanced settings).</li>
        <li>Stop inheriting permissions and give voters Contribute, not Edit.</li>
      </ol>
      <section className="space-y-2 rounded-lg border p-3" aria-labelledby="check-list-heading">
        <h4 id="check-list-heading" className="font-semibold">4. Check list</h4>
        <div className="grid gap-2 md:grid-cols-[1fr_14rem_auto] md:items-end">
          <div className="space-y-1">
            <Label htmlFor="list-site">Site link</Label>
            <Input id="list-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://contoso.sharepoint.com/sites/..." />
          </div>
          <div className="space-y-1">
            <Label htmlFor="list-name">List name</Label>
            <Input id="list-name" value={list} onChange={(e) => setList(e.target.value)} />
          </div>
          <Button size="sm" onClick={() => void check()} disabled={busy || !site.trim() || !list.trim()}>
            {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
            Check list
          </Button>
        </div>
        <fieldset className="space-y-1">
          <legend className="font-medium">Settings {productName()} can't read (confirm each)</legend>
          {CONFIRMS.map((c) => (
            <label key={c.id} className="flex items-start gap-2">
              <Checkbox className="mt-0.5" checked={confirmed.includes(c.id)} onCheckedChange={(v) => setConfirmed(v === true ? [...confirmed, c.id] : confirmed.filter((x) => x !== c.id))} />
              {c.text}
            </label>
          ))}
        </fieldset>
      </section>
      {note && <p role="status">{note}</p>}
      {cur && !problem && (
        <p className="flex items-center gap-1.5" role="status">
          <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-400" /> Votes will come through "{cur.list}".
        </p>
      )}
      {problem && (
        <p role="alert" className="flex items-start gap-1.5 text-amber-300">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {problem}
        </p>
      )}
    </div>
  );
}

/** Fallback: read the form's live Excel workbook when response numbers can't be read. */
export function ExcelSetup({ formId, link, title }: { formId: string; link: string; title: string }) {
  const { boss, save } = useBossSettings();
  const cur = boss.source?.kind === "excel" ? boss.source : null;
  const [path, setPath] = useState("/Boss Rooms votes.xlsx");
  const [drive, setDrive] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const use = async () => {
    setProblem("");
    setBusy(true);
    try {
      const wb = await findWorkbook(path, drive);
      const c = await checkWorkbook(wb);
      if (c.missing.length) return setProblem(`The workbook is missing these columns: ${c.missing.join(", ")}. Check the form's question titles.`);
      await save({ source: { kind: "excel", formId, link, title, ...wb } });
      toast.success(`${productName()} will read votes from the form's workbook.`);
    } catch (e) {
      setProblem(e instanceof SourceError ? `${e.connection}: ${e.message}` : "Excel didn't respond. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2 text-sm">
      <p>In Forms, open Responses, then Open results in Excel once. Forms keeps that workbook up to date in your OneDrive.</p>
      <div className="grid gap-2 md:grid-cols-[1fr_auto] md:items-end">
        <div className="space-y-1">
          <Label htmlFor="xl-path">Workbook path in your OneDrive</Label>
          <Input id="xl-path" value={path} onChange={(e) => setPath(e.target.value)} />
        </div>
        <Button size="sm" variant="outline" onClick={() => void use()} disabled={busy || !path.trim()}>
          {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          Use this workbook
        </Button>
      </div>
      <details>
        <summary className="cursor-pointer text-muted-foreground">Advanced</summary>
        <div className="mt-1 space-y-1">
          <Label htmlFor="xl-drive">OneDrive drive ID (only if {productName()} asks)</Label>
          <Input id="xl-drive" value={drive} onChange={(e) => setDrive(e.target.value)} placeholder="b!..." />
        </div>
      </details>
      {cur && <p role="status">Reading votes from the workbook.</p>}
      {problem && (
        <p role="alert" className="text-amber-300">
          {problem}
        </p>
      )}
    </div>
  );
}
