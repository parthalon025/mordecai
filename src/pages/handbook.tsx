import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, BookOpen, Bot, Copy, History, Layers, Repeat, Save, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RULEBOOK_PATH, rulebookMarkdown } from "@/lib/rulebook";
import { glossary, loop, ruleStack } from "@/lib/handbook-content";
import { writeText } from "@/lib/onedrive-json";
import { MD_COLS, STICKY_TITLE, gridCols } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { PRINCIPLES, expectationsFrame, pillars } from "@/lib/leadership";
import { PRINCIPLE_DOT, practicesOf } from "@/lib/practices";
import { SHOWN_FIRST } from "@/lib/company-model";
import { APP_VERSION, RELEASES, formatVersion } from "@/lib/versions";
import { formatDate } from "@/lib/development";
import { Disclosure, DisclosureControls } from "@/components/strengths/disclosure";
import { fill, productName } from "@/lib/skin";
import { useSkin } from "@/components/strengths/skin-frame";

// The player's handbook: one picture of how CliftonStrengths, Microsoft's
// leadership principles and the dungeon fit together. Everything here is
// generated from the same lists the rest of the app uses, so it can't drift.

/** The same rulebook as plain text, for Gestalt's instructions or knowledge. */
function GestaltRulebook() {
  const text = useMemo(() => rulebookMarkdown(), []);
  const area = useRef<HTMLTextAreaElement>(null);
  const [saving, setSaving] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Rulebook copied", { description: "Paste it into Gestalt's instructions in Copilot Studio." });
    } catch {
      area.current?.select();
      toast.message("Select all and copy", { description: "Your browser blocked automatic copying, so the text is selected for you." });
    }
  }
  async function saveToOneDrive() {
    setSaving(true);
    try {
      await writeText(RULEBOOK_PATH, text);
      toast.success("Rulebook saved to OneDrive", { description: RULEBOOK_PATH });
    } catch {
      toast.error("Couldn't save to OneDrive. Try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section aria-labelledby="gestalt-heading" className="rounded-xl border bg-card p-4">
      <h2 id="gestalt-heading" className="flex items-center gap-2 text-base font-semibold">
        <Bot aria-hidden="true" className="size-4 text-primary" />
        Rulebook for Gestalt
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Gestalt, your Copilot Studio agent, reads this rulebook from your OneDrive so it speaks the same rules and knows every feature. {productName()} saves it
        next to the roster automatically whenever its rules or features change. Save it yourself any time, or copy it to paste somewhere else.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={copy}>
          <Copy aria-hidden="true" className="size-4" />
          Copy rulebook
        </Button>
        <Button size="sm" variant="outline" onClick={saveToOneDrive} disabled={saving}>
          <Save aria-hidden="true" className="size-4" />
          {saving ? "Saving…" : "Save to OneDrive"}
        </Button>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-medium">Show the rulebook</summary>
        <textarea ref={area} readOnly value={text} aria-label="Rulebook for Gestalt" className="mt-2 h-64 w-full rounded-md border bg-background p-2 font-mono text-xs" />
      </details>
    </section>
  );
}

/** Every version, newest first: what changed and where to find it. */
function VersionHistory() {
  return (
    <Disclosure
      id="versions"
      icon={<History aria-hidden="true" className="size-4 text-primary" />}
      title={
        <>
          Version history <span className="font-normal text-muted-foreground">· you're on {formatVersion(APP_VERSION)}</span>
        </>
      }
      summary={`${RELEASES.length} versions. Latest: ${formatVersion(RELEASES[0]!.version)} · ${RELEASES[0]!.name}.`}
    >
      <p className="mt-1 text-sm text-muted-foreground">
        A new version number means new features. When you open {productName()} after an update, What's new shows everything since the version you last used.
      </p>
      <ol className="mt-3 space-y-2">
        {RELEASES.map((r, i) => (
          <li key={r.version}>
            <details open={i === 0} className="rounded-lg border p-3">
              <summary className="cursor-pointer">
                <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs text-primary">{formatVersion(r.version)}</span>{" "}
                <span className="font-semibold">{r.name}</span> <span className="text-xs text-muted-foreground">· {formatDate(r.date, "MMM d, yyyy")}</span>
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{r.summary}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {r.items.map((it) => (
                  <li key={it.title}>
                    <Link to={it.to} className="font-medium text-primary underline-offset-4 hover:underline">
                      {it.title}
                    </Link>
                    : {it.text}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
    </Disclosure>
  );
}

export function HandbookPage() {
  const skin = useSkin();
  const { hash } = useLocation();
  // Links like /handbook#versions land on that section once the page has drawn.
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [hash]);
  const stack = ruleStack();
  const frame = expectationsFrame();
  const terms = glossary();
  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        <div>
          <h1 className="text-xl font-black tracking-[0.12em] uppercase">Player's handbook</h1>
          <p className="text-sm text-muted-foreground">
            {/* wording-ok: the Dungeon Skin names its game layer; other Skins name the product */}
            How CliftonStrengths, your company's leadership principles and {skin.flourishes ? "the dungeon" : skin.product} fit together, in one picture.
          </p>
        </div>
      </div>

      <DisclosureControls className="-mb-2 justify-end" />
      <section aria-labelledby="loop-heading" className="rounded-xl border bg-card p-4">
        <h2 id="loop-heading" className="flex items-center gap-2 text-base font-semibold">
          <Repeat aria-hidden="true" className="size-4 text-primary" />
          {fill("The {campaign} loop")}
        </h2>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {loop().map((s, i) => (
            <li key={s.title} className="flex gap-3 rounded-lg border p-3">
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-sm font-bold text-primary">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-muted-foreground">{s.text}</span>
                <Link to={s.to} className="mt-1 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
                  {s.link}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm">
          Then start again: <span className="font-semibold">This week</span>{fill(", on the {Party} page, shows what needs you next.")}
        </p>
      </section>

      <Disclosure
        id="stack"
        icon={<Layers aria-hidden="true" className="size-4 text-primary" />}
        title="How the rules stack"
        summary={`${stack.length ? "Culture, values, the" : "The"} three leadership principles${frame ? `, then ${frame}` : ""}, all read through CliftonStrengths.`}
      >
        <p className="mt-1 text-sm text-muted-foreground">
          {stack.length ? "The first three layers apply" : "The leadership principles apply"} {fill("to every {crawler}, at every level")}
          {frame ? `; ${frame} is what you add as their manager` : ""}{fill(". CliftonStrengths is the {characterSheet} that reads all of it: it shows where each {crawler} already leads, so you build from strengths instead of gaps.")}
        </p>
        <ol className="mt-3 space-y-2">
          {stack.map((l) => (
            <li key={l.game} className="grid gap-1 rounded-lg border p-3 md:grid-cols-[14rem_1fr]">
              <p className="font-semibold">
                {l.game} <span className="font-normal text-muted-foreground">({l.original})</span>
              </p>
              <div>
                <p className="text-sm">{l.items.join(" · ")}</p>
                <p className="text-xs text-muted-foreground">In {productName()}: {l.where}</p>
              </div>
            </li>
          ))}
          <li className="grid gap-1 rounded-lg border p-3 md:grid-cols-[14rem_1fr]">
            <p className="font-semibold">
              {fill("Every {crawler}'s moves")}{" "}<span className="font-normal text-muted-foreground">(leadership principles)</span>
            </p>
            <div>
              <ul className={cn("grid gap-2 text-sm", MD_COLS[Math.min(PRINCIPLES.length, SHOWN_FIRST)])} aria-label="Principles and what carries them">
                {PRINCIPLES.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span aria-hidden="true" className={cn("size-2 rounded-full", PRINCIPLE_DOT[p.id])} />
                      {p.label}
                    </span>
                    <ul className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">
                      {practicesOf(p.id).length ? (
                        practicesOf(p.id).map((pr) => <li key={pr.id}>{pr.label}</li>)
                      ) : (
                        <li>{p.themes.join(", ")}</li>
                      )}
                    </ul>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted-foreground">
                {fill("In {product}: each practice is matched to the CliftonStrengths themes that tend to carry it, so it shows up as proficiencies, {party} composition, {alliance:many} and the handoff guide.")}
              </p>
            </div>
          </li>
          {frame && (
            <li className="grid gap-1 rounded-lg border p-3 md:grid-cols-[14rem_1fr]">
              <p className="font-semibold">
                Your role at the table <span className="font-normal text-muted-foreground">({frame})</span>
              </p>
              <div>
                <ul className={cn("grid gap-2 text-sm", gridCols(MD_COLS, pillars().length))}>
                  {pillars().map(({ id, label, practices }) => (
                    <li key={id}>
                      <span className="font-medium">{label}</span>
                      <ul className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">
                        {practices.map((x) => (
                          <li key={x.label}>{x.label}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted-foreground">{fill("In {product}: Lead this week, Lead on each {crawler}, and Your leadership.")}</p>
              </div>
            </li>
          )}
        </ol>
      </Disclosure>

      <Disclosure
        id="glossary"
        icon={<BookOpen aria-hidden="true" className="size-4 text-primary" />}
        title="Glossary"
        summary={`${terms.length} terms, from ${terms[0]!.term} to ${terms[terms.length - 1]!.term}: what each means at work and where to find it.`}
      >
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Every game term, what it means at work, and where to find it</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  Term
                </th>
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  What it means
                </th>
                <th scope="col" className="py-1.5 font-medium">
                  Where you'll find it
                </th>
              </tr>
            </thead>
            <tbody>
              {terms.map((g) => (
                <tr key={g.term} className="border-b align-top last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-semibold whitespace-nowrap">
                    {g.term}
                  </th>
                  <td className="py-2 pr-3">{g.means}</td>
                  <td className="py-2 text-muted-foreground">{g.where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>

      <VersionHistory />

      <GestaltRulebook />

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ScrollText aria-hidden="true" className="size-3.5" />
        {fill("Describes how people tend to work, never their performance. {Path:many} and readiness are for development conversations, not ratings.")}
      </p>
    </div>
  );
}
