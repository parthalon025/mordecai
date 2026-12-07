import { useState } from "react";
import { CheckCircle2, ClipboardCopy, ExternalLink, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBossSettings } from "@/hooks/use-boss";
import { CALIBRATION, formIntro, FORM_QUESTIONS } from "@/lib/boss-content";
import { ALL_THEMES, themeLabel } from "@/lib/boss-engine";
import { formDetails, FormsError, isShortFormsLink, learnMap, needsNewTestVote, parseFormLink, readResponse } from "@/lib/boss-forms";
import { safeUrl } from "@/lib/safe-url";
import { DOMAINS } from "@/lib/roster";
import { ExcelSetup, ListSetup } from "@/components/boss/list-setup";
import { midWord, productName } from "@/lib/skin";

const OPTIONS_TEXT = [...ALL_THEMES].sort((a, b) => a.localeCompare(b)).map(themeLabel).join("\n");

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied.`);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it instead.");
  }
}

/** Steps to build the form by hand (plain wording: it's seen outside the app). */
export function BuildSteps() {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm">
      <li>
        {/* wording-ok: the form's name, which Mordecai looks for under every Skin */}
        In Microsoft Forms, create a new form named "Boss Rooms votes". Paste this as its description:
        <blockquote className="mt-1 rounded-md border-l-4 bg-muted/50 px-3 py-2 text-xs">{formIntro()}</blockquote>
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => void copy(formIntro(), "Description")}>
          <ClipboardCopy aria-hidden="true" className="size-4" /> Copy description
        </Button>
      </li>
      <li>
        Add three <strong>Dropdown</strong> questions titled exactly "{FORM_QUESTIONS.first}", "{FORM_QUESTIONS.second}" and "{FORM_QUESTIONS.third}". Make them required. Paste the 34 options into each (Forms adds one option per line):
        <div>
          <Button size="sm" variant="ghost" className="mt-1" onClick={() => void copy(OPTIONS_TEXT, "The 34 options")}>
            <ClipboardCopy aria-hidden="true" className="size-4" /> Copy the 34 options
          </Button>
        </div>
      </li>
      <li>Add a required <strong>Text</strong> question titled exactly "{FORM_QUESTIONS.why}".</li>
      <li>Add an optional <strong>Rating</strong> question (1 to 5) titled exactly "{FORM_QUESTIONS.want}".</li>
      <li>
        Add two optional <strong>Choice</strong> questions titled exactly "{FORM_QUESTIONS.most}" and "{FORM_QUESTIONS.least}", each with the options A, B, C and D.
      </li>
      <li>
        Add an optional <strong>Choice</strong> question titled exactly "{FORM_QUESTIONS.next}" with the options {DOMAINS.join(", ")}, and an optional <strong>Rating</strong> question (1 to 5) titled exactly "{FORM_QUESTIONS.sure}".
      </li>
      <li>
        For the short vote after the {midWord("merge")}, add an optional <strong>Dropdown</strong> question titled exactly "{FORM_QUESTIONS.useful}" with the 34 options, and an optional <strong>Text</strong> question titled exactly "{FORM_QUESTIONS.change}". Make the three strength questions optional too, so the vote after the {midWord("merge")} takes seconds.
      </li>
      <li>In Settings: only people in your organization can respond, record name, allow more than one response, and don't share results with responders.</li>
    </ol>
  );
}

export function VoteSourceSetup() {
  const { boss, save } = useBossSettings();
  const [kind, setKind] = useState<"forms" | "list">(boss.source?.kind === "list" ? "list" : "forms");
  const source = boss.source?.kind === "forms" ? boss.source : null;
  const xl = boss.source?.kind === "excel" ? boss.source : null;
  const [link, setLink] = useState(source?.link ?? xl?.link ?? "");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");
  const [found, setFound] = useState<{ id: string; link: string; title: string } | null>(source ? { id: source.formId, link: source.link, title: source.title } : xl?.formId ? { id: xl.formId, link: xl.link, title: xl.title } : null);
  const [learning, setLearning] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [template, setTemplate] = useState(boss.templateLink);
  const templateUrl = safeUrl(boss.templateLink);

  const check = async () => {
    setProblem("");
    if (isShortFormsLink(link)) {
      setProblem("That's a short link. Open the form in Forms, then copy the full link from the address bar (it has id= in it).");
      return;
    }
    const parsed = parseFormLink(link);
    if (!parsed) {
      setProblem("That doesn't look like a Microsoft Forms link. Paste the full link from your browser's address bar.");
      return;
    }
    setChecking(true);
    try {
      const d = await formDetails(parsed.id);
      setFound({ ...parsed, title: d.title });
      await save({ source: { kind: "forms", formId: parsed.id, link: parsed.link, title: d.title, map: null, calibratedRef: 0, sequential: "" } });
    } catch (e) {
      setProblem(e instanceof FormsError ? e.message : "Microsoft Forms didn't respond. Try again in a moment.");
    } finally {
      setChecking(false);
    }
  };

  const learn = async () => {
    if (!found) return;
    setLearning(true);
    setMissing([]);
    setProblem("");
    try {
      // Walk response numbers from the start; a new form has only the test vote.
      let n = 0;
      let last = 0;
      let gaps = 0;
      let misses = 0;
      let rec: Record<string, unknown> | null = null;
      while (misses < 4 && n < 1000) {
        n++;
        const r = await readResponse(found.id, n);
        if (r) {
          if (n - last > 1) gaps += n - last - 1;
          last = n;
          rec = r;
          misses = 0;
        } else misses++;
      }
      if (!rec) {
        setProblem("No responses yet. Send the test vote, wait a few seconds, then select I sent it.");
        return;
      }
      const { map, missing: miss } = learnMap(rec);
      if (!map) {
        setMissing(miss);
        return;
      }
      await save({ source: { kind: "forms", formId: found.id, link: found.link, title: found.title, map, calibratedRef: last, sequential: gaps === 0 ? "yes" : "no" } });
      toast.success(`Your form is ready for ${midWord("bossRoom", true)}.`);
    } catch (e) {
      setProblem(e instanceof FormsError ? e.message : "Microsoft Forms didn't respond. Try again in a moment.");
    } finally {
      setLearning(false);
    }
  };

  const ready = source?.map;
  return (
    <div className="space-y-4">
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="mb-1 text-sm font-medium">Where {midWord("crawler", true)} vote</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="vote-source" checked={kind === "forms"} onChange={() => setKind("forms")} />
          Microsoft Form (recommended)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="vote-source" checked={kind === "list"} onChange={() => setKind("list")} />
          SharePoint list
        </label>
      </fieldset>
      {kind === "list" ? (
        <ListSetup />
      ) : (
        <ol className="space-y-4">
          <li className="space-y-2 rounded-lg border p-3">
            <h4 className="text-sm font-semibold">1. Get the form</h4>
            {templateUrl ? (
              <p className="text-sm">
                <a href={templateUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2">
                  Duplicate the {midWord("bossRoom", true)} template <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>{" "}
                and keep the question titles as they are. Can't open it? Build it with the steps below.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">No template link is set for your organization yet, so build the form with these steps (about 5 minutes).</p>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Build the form step by step</summary>
              <div className="mt-2">
                <BuildSteps />
              </div>
            </details>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Set the template link for your organization</summary>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <div className="min-w-64 flex-1 space-y-1">
                  <Label htmlFor="boss-template">Template duplicate link</Label>
                  <Input id="boss-template" value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="https://forms.office.com/..." />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const ok = !template.trim() || (safeUrl(template) && /^https:\/\//i.test(template.trim()));
                    if (!ok) return void toast.error("Use a full https link.");
                    void save({ templateLink: template.trim() }).then(() => toast.success("Template link saved."));
                  }}
                >
                  Save link
                </Button>
              </div>
            </details>
          </li>
          <li className="space-y-2 rounded-lg border p-3">
            <h4 className="text-sm font-semibold">2. Link your form</h4>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-64 flex-1 space-y-1">
                <Label htmlFor="boss-form-link">Your form's link</Label>
                <Input id="boss-form-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://forms.office.com/Pages/ResponsePage.aspx?id=..." aria-describedby="boss-form-help" />
              </div>
              <Button size="sm" onClick={() => void check()} disabled={checking || !link.trim()}>
                {checking && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                Check form
              </Button>
            </div>
            <p id="boss-form-help" className="text-xs text-muted-foreground">
              {productName()} reads this form through your Microsoft Forms connection. Only you can see the answers it reads.
            </p>
            {found && (
              <p className="flex items-center gap-1.5 text-sm" role="status">
                <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-400" />
                Found "{found.title || "your form"}".
              </p>
            )}
          </li>
          <li className="space-y-2 rounded-lg border p-3">
            <h4 className="text-sm font-semibold">3. Send one test vote</h4>
            <p className="text-sm">
              So {productName()} knows which question is which, open your form and answer: {CALIBRATION.first}, {CALIBRATION.second}, {CALIBRATION.third}; why "{CALIBRATION.why}"; want to lead {CALIBRATION.want}; most like me {CALIBRATION.most}; least like me {CALIBRATION.least}; test next {CALIBRATION.next}; how sure {CALIBRATION.sure}; most useful strength {CALIBRATION.useful}; one thing to change "{CALIBRATION.change}". Skip any question your form doesn't have. It never counts in a session.
            </p>
            {source?.map && needsNewTestVote(source.map) && (
              <p role="status" className="rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-sm">
                Your form was set up before the new questions. Votes still come through. To use them, retitle the approach questions "{FORM_QUESTIONS.most}" and "{FORM_QUESTIONS.least}", add the new optional questions above, then send a new test vote.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {found && (
                <Button asChild size="sm" variant="outline">
                  <a href={found.link} target="_blank" rel="noreferrer">
                    Open the form <ExternalLink aria-hidden="true" className="size-4" />
                  </a>
                </Button>
              )}
              <Button size="sm" onClick={() => void learn()} disabled={!found || learning}>
                {learning && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}I sent it
              </Button>
            </div>
            {missing.length > 0 && (
              <div role="alert" className="rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-sm">
                <p className="font-medium">These questions didn't match the template. Fix the title or the answer, then send the test vote again:</p>
                <ul className="mt-1 list-disc pl-5">
                  {missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            {ready && (
              <p className="flex items-center gap-1.5 text-sm" role="status">
                <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-400" />
                Ready. Votes will come through this form.
              </p>
            )}
          </li>
          {found && (
            <li className="rounded-lg border p-3">
              <details open={source?.sequential === "no" || boss.source?.kind === "excel"}>
                <summary className="cursor-pointer text-sm font-semibold">Votes not coming through? Read the form's Excel workbook instead</summary>
                <div className="mt-2">
                  <ExcelSetup formId={found.id} link={found.link} title={found.title} />
                </div>
              </details>
            </li>
          )}
        </ol>
      )}
      {problem && (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-amber-300">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {problem}
        </p>
      )}
    </div>
  );
}
