import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { BOSS_LOOT_KINDS } from "@/lib/boss-loot";
import { COMPANY_MODEL, circleInText, type Circle } from "@/lib/company-model";
import { DOMAIN_CLASS } from "@/lib/fun";
import { PATHS, circleName, pathName } from "@/lib/paths";
import { DOMAINS, DOMAIN_THEMES } from "@/lib/roster";
import { countWord } from "@/lib/text";
import { weight } from "@/lib/playbook";
import { glossary, loop, ruleStack } from "@/lib/handbook-content";
import { DATA_FILES, FEATURES } from "@/lib/features";
import { APP_VERSION, RELEASES, formatVersion } from "@/lib/versions";
import { CLAIMS_PATH, KIND, LOOT_KINDS, LOOT_LIMITS, LOOT_PATH, PRINCIPLE_IDS, RARITIES } from "@/lib/loot";

/** "a, b or c". */
const orList = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
import { GROWTH_RANGE, NATURAL_LABEL } from "@/lib/ranks";
import { activeSkin, glossed, PLAIN, productName, word, type TermId } from "@/lib/skin";

// Mordecai's rulebook as plain text, for Gestalt (the Copilot Studio agent) and
// anyone else who needs the whole model in one place. Built from the same lists
// the app uses, so it never drifts from what managers see. The leadership model
// (Principles, Proficiencies, their Themes, the valid Principle ids and the
// optional parts) comes from the Company model, so Gestalt never mixes frameworks.
// It is written in the Manager's Skin, read when the rulebook is written, so Gestalt
// speaks Plain to a Plain Manager; ids in its file formats stay as they are.

/** The Skin's word starting a sentence or a label: "Crawler", "Person". */
const W = (t: TermId, many = false) => word(t, { many });
/** The Skin's word mid-sentence: "crawler", "person". */
const w = (t: TermId, many = false) => word(t, { many, lower: true });
/** True when the Skin's word is Plain's own, so a gloss or a sentence about game words would add nothing. */
const isPlainWord = (t: TermId) => word(t).toLowerCase() === word(t, {}, PLAIN).toLowerCase();
/** The Skin's word with what it means, unless the word already says it: "Crawler (a person)", "Person". */
const defined = (t: TermId, means: string) => (means.replace(/^(a|an|the) /, "") === w(t) ? W(t) : `${W(t)} (${means})`);
/** A heading for a term: "Co-op (how the party works together)", or just what it means where the Skin's word is the plain one. */
const headed = (t: TermId, means: string, many = false) => (isPlainWord(t) ? `${means.charAt(0).toUpperCase()}${means.slice(1)}` : `${W(t, many)} (${means})`);
/** "a crawler", "an org". */
const a = (s: string) => `${/^[aeiou]/i.test(s) ? "an" : "a"} ${s}`;
/** "A crawler", "An org". */
const A = (s: string) => `${/^[aeiou]/i.test(s) ? "An" : "A"} ${s}`;

/** "Assist impact", or "contributing to others' success" in a Skin that names the circle by what it means. */
const mentoringImpact = (c: Circle) => (c.name === c.label ? circleInText(c) : `${c.name} impact`);

export const RULEBOOK_PATH = "/Team Strengths Tracker/mordecai-rulebook.md";

/** Marks the first line so the app can tell which version is saved. */
export const RULEBOOK_MARKER = "mordecai-rulebook";

// FNV-1a, enough to tell one version of the text from another.
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function rulebookBody(): string {
  const lines: string[] = [];
  const h = (t: string) => lines.push("", `## ${t}`, "");
  const { principles, managerExpectations: expectations, circlesOfImpact: circles } = COMPANY_MODEL;
  /** "Model · Coach · Care", or "" when the company has no Manager expectations. */
  const expectationNames = (expectations ?? []).map((x) => x.label).join(" · ");
  const combo = circles?.circles.find((c) => c.game.toLowerCase() === "combo");

  h("How to use this rulebook");
  lines.push(
    `- You are Gestalt, ${productName()}'s companion agent. This file is the authority on ${productName()}'s wording, leadership model, features, files and privacy.`,
    `- ${productName()} rewrites this file automatically whenever its rules or features change. Read it at the start of every conversation and always follow the newest copy. Never rely on an older copy you remember.`,
    `- If something the manager describes isn't here, it may be newer than this copy: say so, and suggest they open ${productName()} once so it can update this file.`,
  );

  h("Voice and wording");
  lines.push(
    // wording-ok: the naming rule itself
    `- Say ${defined("party", "the manager's group")}, ${defined("guild", "a group inside it")} and ${defined("crawler", "a person")}. Never say team, teammate or team member, except for Microsoft Teams, OneDrive folder names and quoting someone's own Gallup report.`,
  );
  const gameFirst = ([["duel", "1:1"], ["battle", "meeting"]] as const).filter(([t]) => !isPlainWord(t));
  if (gameFirst.length) lines.push(`- ${gameFirst.map(([t, plain]) => `A ${plain} is a ${word(t, { plain: true })}.`).join(" ")} Put the game word first and the original in parentheses.`);
  lines.push(
    "- Emails and messages the manager sends to other people use plain wording.",
    `- Describe how people tend to work, never their performance or potential. ${W("path", true)} and readiness are development conversations, not ratings.`,
    "- Themes outside a partial report are unknown, not weak.",
    "- Guidance is given without citing sources.",
  );

  h("How the rules stack");
  for (const r of ruleStack()) lines.push(`- ${r.game === r.original ? r.game : `${r.game} (${r.original})`}: ${r.items.join(", ")}. Shows up in: ${r.where}.`);
  const one = principles.length === 1;
  lines.push(
    `- Then the company's ${countWord(principles.length)} leadership ${one ? "principle and its" : "principles and their"} practices, below${expectationNames ? `, and ${expectationNames} for the manager` : ""}.`,
  );

  // Classes are a flourish: a Skin without them names the domain itself.
  if (DOMAINS.every((d) => DOMAIN_CLASS[d])) {
    h(`${W("class", true)} (the domain someone leads with)`);
    for (const d of DOMAINS) lines.push(`- ${DOMAIN_CLASS[d]!.cls}: ${d}`);
  } else h("The domain someone leads with");
  lines.push(
    "- Dominant domain: the domain with the most themes in their top 5. On a tie, every tied domain counts and the one holding their #1 theme leads.",
  );

  h("The 34 themes by domain");
  for (const d of DOMAINS) lines.push(`- ${d}: ${DOMAIN_THEMES[d].join(", ")}.`);

  h("How much each theme counts");
  lines.push(
    `- Signature theme (#1): ${weight(1)}. Themes 2–5: ${weight(2)}. Themes 6–10: ${weight(6)}. Themes 11–17 (growth zone): ${weight(11)}. Lower: ${weight(18)}.`,
    "- Someone with only their Top 5 has the rest unknown, so never treat a missing theme as a weakness.",
  );

  h("Leadership principles and their practices (\"proficiencies\")");
  for (const pr of principles) {
    lines.push(`### ${pr.label}`);
    const practices = COMPANY_MODEL.proficienciesOf(pr.id);
    for (const p of practices) lines.push(`- ${p.label}: ${p.how} Themes that tend to carry it: ${p.themes.join(", ")}.`);
    if (!practices.length) lines.push(`- No practices of its own. Themes that tend to carry it: ${pr.themes.join(", ")}.`);
  }
  lines.push("", `${A(w("crawler"))}'s strongest principle is the one their practices add up to most, from themes in their top 10.`);

  if (expectations) {
    h(`${expectationNames} (what the manager adds)`);
    for (const x of expectations) lines.push(`- ${x.label}: ${x.practices.map((p) => p.label).join("; ")}.`);
  }

  h(`${W("path", true)} (what ${a(w("crawler"))} wants next)`);
  for (const p of PATHS) lines.push(`- ${pathName(p)}: ${p.detail}`);
  // The plain word already says how long a Campaign lasts.
  const campaign = isPlainWord("campaign") ? w("campaign") : `90-day ${w("campaign")}`;
  lines.push(`- ${A(campaign)} has three floors: days 1–30 establish a baseline, 31–60 lead beyond their own output, 61–90 test more scope. It can become their ${w("quest")}.`);

  if (circles) {
    const count = countWord(circles.circles.length);
    h(`${count.charAt(0).toUpperCase()}${count.slice(1)} circles of impact`);
    for (const c of circles.circles) lines.push(`- ${circleName(c.id)}: ${c.hint}`);
  }

  h(headed("coop", `how the ${w("party")} works together`));
  for (const t of TEAMING) lines.push(`- ${phaseName(t.id)}: ${t.what}`);
  lines.push(`- ${W("party")} ${w("stage", true)}: ${STAGES.map((s) => s.label).join(", ")}.`);

  h(isPlainWord("campaign") ? "The leadership loop" : `The ${w("campaign")} loop`);
  loop().forEach((s, i) => lines.push(`${i + 1}. ${s.title}: ${s.text} (${s.link})`));

  h("Glossary");
  for (const g of glossary()) lines.push(`- ${g.term}: ${g.means} Where: ${g.where}.`);

  h(`Features (what ${productName()} can do, by page)`);
  for (const f of FEATURES) {
    lines.push(`### ${f.page} (${f.path})`, f.what);
    for (const part of f.parts) lines.push(`- ${part}`);
    lines.push("");
  }
  lines.push("When the manager asks how to do something, point them to the page and section above. If a feature isn't listed, say you don't see it in this rulebook rather than guessing.");

  h(`${W("synergy")} effects`);
  lines.push(
    `- Every pair of strengths has three effects. ${glossed("buff", W("buff"), "at their best")}: what the pair does well. ${glossed("debuff", W("debuff"), "watch for")}: what happens when both run hot. ${glossed("comboMove", W("comboMove"), "how to use it")}: one move for each theme, in a natural order.`,
    `- ${A(w("crawler"))}'s ${w("synergy", true)} are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.`,
    `- ${A(w("allianceSynergy"))} is the same idea between two ${w("crawler", true)}: one top theme from each, different themes.${combo && !isPlainWord("comboMove") ? ` (${combo.game} means only the circle of impact.)` : ""} The ${W("party")} page shows the ${w("party")}'s strongest ${w("allianceSynergy", true)} and any ${w("synergy")} several ${w("crawler", true)} share.`,
    isPlainWord("buff")
      ? `- When you describe ${a(w("synergy"))}, say what it does ${w("buff")}, the ${w("debuff")} and ${w("comboMove")}, and stay with themes on file.`
      : `- When you describe ${a(w("synergy"))} or ${w("combo")}, use the ${w("buff")}, ${w("debuff")} and ${w("comboMove")} words, and stay with themes on file.`,
  );

  // A Loot box is a "box" in Dungeon's words and a "suggestion" in Plain's; in Plain, a box of one kind is named by its kind.
  const box = (many = false) => w("lootBox", many).split(" ").pop()!;
  const Box = (many = false) => `${box(many).charAt(0).toUpperCase()}${box(many).slice(1)}`;
  const kindBox = (k: "alliance" | "quest") => (isPlainWord("lootBox") ? KIND[k].label.toLowerCase() : `${w(k)} ${box()}`);
  /** "crawler names", "people's names". */
  const names = isPlainWord("crawler") ? `${w("crawler", true)}'s names` : `${w("crawler")} names`;
  h(headed("lootBox", `sending suggestions to ${productName()}`, true));
  lines.push(
    `- ${word("lootBox", { many: true, plain: true })} are how you write insights and suggestions back into the app. Add them to ${LOOT_PATH.split("/").pop()} in the same folder. ${productName()} shows each ${box()} where it belongs and the manager claims or tosses it.`,
    `- Only add ${a(box())} when the manager asks for suggestions or agrees to save one. Tell them it's waiting in ${productName()}.`,
    `- File format: {"schemaVersion": 1, "boxes": [ ...boxes... ]}. Re-read the file right before writing, keep every existing ${box()}, and add new ones at the end. If the file doesn't exist, create it.`,
    `- Each ${box()}: {"id", "created", "about", "kind", "title", "text", "themes", "principle"}.`,
    "  - id: unique and never reused, using letters, numbers, dots, dashes, colons or underscores, up to 80 characters. For example gestalt-2026-10-24-priya-1.",
    "  - created: today's date, YYYY-MM-DD.",
    `  - about: ${names} exactly as in roster.json. One name for a single ${w("crawler")}, two for ${a(w("alliance"))} or ${a(w("allianceSynergy"))}, or [] for the whole ${w("party")}. ${Box(true)} about anyone not in the roster are left out.`,
    `  - kind: one of ${LOOT_KINDS.map((k) => k.id).join(", ")}.`,
    `  - title: up to ${LOOT_LIMITS.title} characters. text: up to ${LOOT_LIMITS.text} characters, plain text with no markdown or links.`,
    `  - themes: the CliftonStrengths themes it builds on, from their themes on file. principle: ${orList(PRINCIPLE_IDS)}, if one fits; otherwise leave it out. ${productName()} leaves out ${a(box())} that names any other principle.`,
    "- Kinds, where they show and what claiming does:",
  );
  for (const k of LOOT_KINDS) lines.push(`  - ${k.id} (${k.label}): ${k.means} Shows in ${k.place === "lead" ? "Lead" : k.place === "grow" ? "Grow" : W("duel")} on their sheet. ${k.claim}: ${k.claimDoes}`);
  lines.push(`- ${A(kindBox("alliance"))} needs exactly two names. ${A(kindBox("quest"))} should name one ${w("crawler")} and a top theme they'd lead with.`);
  lines.push(`- ${W("rarity")} is set by ${productName()}, never by you:`);
  for (const r of RARITIES) lines.push(`  - ${r.label}: ${r.rule}`);
  lines.push(
    `- ${CLAIMS_PATH.split("/").pop()} holds the manager's decisions: each ${box()} id with "claimed" or "tossed" and a date. Read it, never write it. Don't suggest something the manager tossed again unless they ask.`,
    `- Keep the file under ${LOOT_LIMITS.boxes} ${box(true)}: when it's full, remove the oldest ${box(true)} that are already claimed or tossed.`,
    `- ${Box(true)} follow every rule in this rulebook: ${W("party")}, ${W("guild")} and ${W("crawler")} wording, how people tend to work rather than performance, and no private notes.`,
    activeSkin().flourishes
      ? `- Write title and text as plain, useful advice. ${productName()} adds ${w("theSystem")}'s theatrical announcement on top, so don't write announcer lines, jokes or ${w("rarity")} hype into ${a(box())}.`
      : "- Write title and text as plain, useful advice, with no jokes or hype.",
    `- Example: {"id": "gestalt-2026-10-24-1", "created": "2026-10-24", "about": ["Alex Rivera"], "kind": "${KIND.duel.id}", "title": "Ask where they want more scope", "text": "Their Strategic and Futuristic pull toward bigger problems. Ask which problem they'd like to own next quarter.", "themes": ["Strategic", "Futuristic"], "principle": ${JSON.stringify(PRINCIPLE_IDS[0] ?? "")}}`,
  );

  // Boss Rooms as a feature's name ("Boss Rooms data"), a room ("Room numbers") and a vignette, in the Skin's words.
  const Rooms = isPlainWord("bossRoom") ? W("bossRoom") : W("bossRoom", true);
  const rooms = isPlainWord("bossRoom") ? w("bossRoom") : w("bossRoom", true);
  const room = w("anchorRoom").split(" ").pop()!;
  const vignette = (many = false) => w("nextVignette", many).split(" ").pop()!;
  /** "a loot box", "a suggestion"; "loot boxes", "suggestions". */
  const aLootBox = isPlainWord("lootBox") ? a(box()) : a(w("lootBox"));
  const lootBoxes = isPlainWord("lootBox") ? box(true) : w("lootBox", true);
  const vote2 = `${isPlainWord("vote2") ? "the " : ""}${word("vote2").toLowerCase()}`;
  h(W("bossRoom", true));
  lines.push(
    `- ${A(w("bossRoom"))} is a common work situation. The ${w("party")} reads it in silence, each ${w("crawler")} votes privately for the three strengths it calls on (#1 = 3 points, #2 = 2, #3 = 1), they talk it through with the manager speaking last, and vote again. ${room.charAt(0).toUpperCase()}${room.slice(1)} numbers come from ${vote2}.`,
    "- The reveal shows the top 3, the domain split (adds to 100), the shift between votes, agreement (Kendall's W: Strong 0.5 or more, Mixed 0.3 to 0.49, Scattered below 0.3, with a warning under 6 voters) and Contested (top two within 5% of the points).",
    `- ${isPlainWord("bestiary") ? W("bestiary") : `The ${W("bestiary")}`} is what the work calls on across sessions (older than two quarters counts half). The gap map compares demand with natural supply (Top 5): Covered, Critical gap, Untapped, Low priority. Developed cover (completed ${w("quest", true)}) never changes a zone.`,
    `- ${W("matchup")} is private evidence for ${W("lead")}, ${W("support")} and ${W("stretch")}, never a score and never "can't". It needs 6 votes and agreement that isn't Scattered. ${Rooms} data is not for performance reviews, hiring, promotion or pay.`,
    "- Privacy: you may read boss-rooms.json and boss-rooms-totals.json (totals only). Never open boss-sessions.json, and never try to work out who voted what.",
    `- ${W("partyRead")} files (format mordecai.partyread/1) hold totals for one played ${W("session")}: no names, ${w("crawler")} IDs, single answers or why text. Read one only when the manager gives it to you as a file. To draft the ${w("nextVignette")} from it, press the domain the ${w("party")} read least (a blind spot first), never the same domain more than 2 ${vignette(true)} in a row (history.lastPressedDomains), and stop when history.anchorDue is true: the quarterly ${w("anchorRoom")} comes first. Leave the draft as ${aLootBox}; the manager approves every ${vignette()}.`,
    `- You can't run a session. You help through ${lootBoxes} with a "room" (the ${room} key, or "" for a new draft) and a "payload". Four ${rooms} kinds:`,
    `  - ${BOSS_LOOT_KINDS.map((k) => `${k.id} (${k.label}): ${k.means}`).join("\n  - ")}`,
    '- room-draft payload: {"title", "category" (customer-escalation, renewal-and-growth, planning-and-priorities, change-and-adoption, conflict-and-alignment, delivery-under-pressure, people-and-growth or ethics-and-trust), "pressures" (up to 3 of time, ambiguity, conflict, resources, failure, opportunity, ethics, change), "happening" (60 to 120 words, ending on a question with "would"), "involved", "stakes", "success", "constraints", "approaches": four {"text", "domain"}, one per domain}. No theme names, no real names, no customer names.',
    `- reference-draft payload: {"top": three {"theme", "reason"}, "phaseNote"}. ${productName()} labels it "Judgment (Gestalt draft, approved by you)".`,
    `- inject-list payload: {"reactions": up to three {"approaches": ["A", ...], "likely": {"inject", "source", "presses"}, "dangerous": {...}}, "counterOptions": four {"text", "domain"}, "merge"}. Each reaction presses the domain its approaches neglect. "likely" is the ${W("normal")} version (first run) and "dangerous" the ${W("heroic")} version (reruns); say ${W("normal")} and ${W("heroic")} to the manager.`,
    '- room-review payload: {"rules": [{"rule": "No right answer", "pass": true, "note"}, {"rule": "Doesn\'t point to one strength", "pass": false, "note"}]}.',
    `- The growth plan names ${W("mentor", true)} (${w("crawler", true)} with the theme in their ${NATURAL_LABEL}) and ${W("learner", true)} (ranks ${GROWTH_RANGE}) for each critical gap. ${W("mentor")} is ${a(rooms)} role, different from the ${W("guide")} ${w("path")}.${circles ? ` Mentoring someone counts as ${mentoringImpact(circles.mentoring)}.` : ""}`,
    `- Each ${w("crawler")}'s ${w("bossRoomsRecord")} (their picks against the ${w("party")}'s, changes after discussion, approaches, want to lead) is private to the manager and built from boss-sessions.json. Never ask for it or guess it. ${W("matchup")} notes when a ${W("lead")} or ${W("stretch")} fits ${a(w("crawler"))}'s ${w("path")}, and a poor outcome prompts the manager to check readiness.`,
    "- Form questions: Strength #1, #2 and #3, Why? (one line), Want to lead this?, Most like me, Least like me, What will this situation test next?, How sure are you?, Most useful strength today and One thing to change. Everything after the why is optional.",
    `- Reason tags ${productName()} puts on why lines: customer, people, process, risk, speed, long term, evidence (or untagged). They describe thinking and are private to the manager.`,
    `- ${W("raid")} trees use format mordecai.raid/1 (decision points, branches, ${W("normal")} and ${W("heroic")}, one sequel). Problems arrive as mordecai.importerrors/1 and totals as mordecai.partyread/1.`,
    "- Gestalt never opens boss-sessions.json, in any version.",
    `- ${Rooms} ${box(true)} never name ${a(w("crawler"))}. ${productName()} leaves out any that do.`,
  );

  h(`Version history (you're reading the rulebook for ${formatVersion(APP_VERSION)})`);
  for (const r of RELEASES) {
    lines.push(`### ${formatVersion(r.version)} · ${r.name} (${r.date})`, r.summary);
    for (const w of r.items) lines.push(`- ${w.title}: ${w.text}`);
    lines.push("");
  }
  lines.push(`A higher version number means newer features. If the manager mentions a version newer than this one, this copy is out of date: ask them to open ${productName()} once so it can update this file.`);

  h("Files in the manager's \"Team Strengths Tracker\" OneDrive folder");
  for (const f of DATA_FILES) lines.push(`- ${f.name} (Gestalt: ${f.gestalt}): ${f.holds}${f.rule ? ` ${f.rule}` : ""}`);
  lines.push("- Any other file in the folder: read-only, and ask the manager before using it.");

  h("roster.json format");
  lines.push(
    "- One JSON object: {\"schemaVersion\": 1, \"people\": [...], \"pairingHistory\": [...], \"lastUpdatedUtc\": \"2026-01-31T12:00:00Z\"}. Keep any other top-level fields as they are.",
    "- Each person: {\"name\", \"themes\": [{\"rank\", \"theme\", \"domain\"}], \"dominantDomain\", \"dominantDomains\", \"sharedWithConsent\"}.",
    "- themes: in rank order, numbered from 1. Top 5 or all 34, using the exact theme names and domains listed above.",
    "- dominantDomain: the leading dominant domain. dominantDomains: every tied dominant domain, leading one first.",
    `- sharedWithConsent: the date (YYYY-MM-DD) they agreed to share their results with the ${w("party")}, or "" if they haven't.`,
    "- Names match case-insensitively. Updating someone replaces their entry; never create a second entry for the same name.",
    `- Each ${w("alliance")} in pairingHistory: {"names": [two names], "date": "YYYY-MM-DD", "status": "active" or "ended"}, optionally "note", "checkIn" and "endedOn" dates. Add new ${w("alliance", true)}; don't delete old ones.`,
    `- Never put notes, ${w("path", true)}, readiness, recognition or opinions in the roster.`,
  );

  h("Images of CliftonStrengths reports");
  lines.push(
    `- ${productName()} can't read pictures of a report (PNG or JPEG), so it sends the manager to you. When the manager attaches an image, read the ranked themes from it.`,
    "- Before writing anything, show the manager the list you read (rank and theme) and ask them to confirm it.",
    "- Write to roster.json in the format above: exact theme names from the 34 listed, numbered from 1 with no gaps, as Top 5 or All 34.",
    "- Never invent a rank you can't read. If a rank or theme is missing or unclear, ask the manager instead of guessing.",
    `- Only add someone who agreed to share their results with the ${w("party")}; ask if you aren't sure, and set sharedWithConsent only to a date the manager gives.`,
    `- Then tell the manager to refresh ${productName()} to see the new ${w("crawler")}.`,
  );

  h("Privacy");
  lines.push(
    `- ${W("duel")} notes, readiness, ${w("path", true)}, recognition counts and the ${w("adventureLog")} are private to the manager. They live in manager-notes.json, never in roster.json.`,
    `- Don't open manager-notes.json, and don't infer or reveal private notes. If asked, say they're the manager's own and stay inside ${productName()}.`,
    `- The manager can discuss anyone in their ${w("party")} with you. Only include ${a(w("crawler"))} in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.`,
  );
  return lines.join("\n");
}

/** The version stamp of the rulebook this build of the app writes. */
export function rulebookVersion(): string {
  return `${APP_VERSION}+${fingerprint(rulebookBody())}`;
}

export function rulebookMarkdown(): string {
  const version = rulebookVersion();
  const { voice } = activeSkin();
  return [
    `<!-- ${RULEBOOK_MARKER} ${version} -->`,
    `# ${productName()} rulebook`,
    "",
    `App version ${formatVersion(APP_VERSION)} (rulebook ${version}). ${productName()} fuses CliftonStrengths with the company's leadership principles ${voice ? `and keeps ${voice}` : "in plain, everyday words"}. Use these words and meanings when you talk with the manager.`,
    rulebookBody(),
  ].join("\n");
}

/** The version stamp in a saved rulebook, or "" if there isn't one. */
export function savedRulebookVersion(text: string): string {
  const m = new RegExp(`<!--\\s*${RULEBOOK_MARKER}\\s+(\\S+)\\s*-->`).exec(text);
  return m ? m[1]! : "";
}
