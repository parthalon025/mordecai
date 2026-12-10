import { STAGES, TEAMING, phaseName } from "@/lib/coaching";
import { BOSS_LOOT_KINDS } from "@/lib/boss-loot";
import { COMPANY_MODEL, circleInText, type Circle } from "@/lib/company-model";
import { DOMAIN_CLASS } from "@/lib/fun";
import { PATHS, circleName, pathName } from "@/lib/paths";
import { DOMAINS, DOMAIN_THEMES } from "@/lib/roster";
import { countWord, capitalize, fingerprint } from "@/lib/text";
import { weight } from "@/lib/playbook";
import { glossary, loop, ruleStack } from "@/lib/handbook-content";
import { DATA_FILES, FEATURES } from "@/lib/features";
import { APP_VERSION, RELEASES, formatVersion } from "@/lib/versions";
import { CLAIMS_PATH, KIND, LOOT_KINDS, LOOT_LIMITS, LOOT_PATH, PRINCIPLE_IDS, RARITIES } from "@/lib/loot";

/** "a, b or c". */
const orList = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
import { GROWTH_RANGE, naturalLabel } from "@/lib/ranks";
import { GALLUP_REPORTS } from "@/lib/report-import";
import { activeSkin, fill, glossed, isPlainWord, labelWord, midWord, productName, type TermId, withArticle, word } from "@/lib/skin";

// Mordecai's rulebook as plain text, for Gestalt (the Copilot Studio agent) and
// anyone else who needs the whole model in one place. Built from the same lists
// the app uses, so it never drifts from what managers see. The leadership model
// (Principles, Proficiencies, their Themes, the valid Principle ids and the
// optional parts) comes from the Company model, so Gestalt never mixes frameworks.
// It is written in the Manager's Skin, read when the rulebook is written, so Gestalt
// speaks the Manager's Skin; ids in its file formats stay as they are.

/** The Skin's word with what it means, unless the word already says it: "Crawler (a person)", "Person". */
const defined = (t: TermId, means: string) => (means.replace(/^(a|an|the) /, "") === midWord(t) ? labelWord(t) : `${labelWord(t)} (${means})`);
/** A heading for a term: "Co-op (how the party works together)", or just what it means where the Skin's word is the plain one. */
const headed = (t: TermId, means: string, many = false) => (isPlainWord(t) ? capitalize(means) : `${labelWord(t, many)} (${means})`);

/** "Assist impact", or "contributing to others' success" in a Skin that names the circle by what it means. */
const mentoringImpact = (c: Circle) => (c.name === c.label ? circleInText(c) : `${c.name} impact`);

export const RULEBOOK_PATH = "/Team Strengths Tracker/mordecai-rulebook.md";

/** Marks the first line so the app can tell which version is saved. */
export const RULEBOOK_MARKER = "mordecai-rulebook";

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
    `- Describe how people tend to work, never their performance or potential. ${labelWord("path", true)} and readiness are development conversations, not ratings.`,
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
    h(`${labelWord("class", true)} (the domain someone leads with)`);
    for (const d of DOMAINS) lines.push(`- ${DOMAIN_CLASS[d]!.cls}: ${d}`);
  } else h("The domain someone leads with");
  lines.push(
    `- Dominant domain: the domain with the most themes in their ${midWord("top5")}. On a tie, every tied domain counts and the one holding their #1 theme leads.`,
  );

  h("The 34 themes by domain");
  for (const d of DOMAINS) lines.push(`- ${d}: ${DOMAIN_THEMES[d].join(", ")}.`);

  h("How much each theme counts");
  lines.push(
    `- Signature theme (#1): ${weight(1)}. Themes 2–5: ${weight(2)}. Themes 6–10: ${weight(6)}. Themes 11–17 (growth zone): ${weight(11)}. Lower: ${weight(18)}.`,
    `- Someone with only their ${midWord("top5")} has the rest unknown, so never treat a missing theme as a weakness.`,
  );

  h("Leadership principles and their practices (\"proficiencies\")");
  for (const pr of principles) {
    lines.push(`### ${pr.label}`);
    const practices = COMPANY_MODEL.proficienciesOf(pr.id);
    for (const p of practices) lines.push(`- ${p.label}: ${p.how} Themes that tend to carry it: ${p.themes.join(", ")}.`);
    if (!practices.length) lines.push(`- No practices of its own. Themes that tend to carry it: ${pr.themes.join(", ")}.`);
  }
  lines.push("", `${fill("{Crawler:a}")}'s strongest principle is the one their practices add up to most, from themes in their top 10.`);

  if (expectations) {
    h(`${expectationNames} (what the manager adds)`);
    for (const x of expectations) lines.push(`- ${x.label}: ${x.practices.map((p) => p.label).join("; ")}.`);
  }

  h(`${labelWord("path", true)} (what ${fill("{crawler:a}")} wants next)`);
  for (const p of PATHS) lines.push(`- ${pathName(p)}: ${p.detail}`);
  // The plain word already says how long a Campaign lasts.
  const campaign = isPlainWord("campaign") ? midWord("campaign") : `90-day ${midWord("campaign")}`;
  lines.push(`- ${withArticle(campaign, true)} has three floors: days 1–30 establish a baseline, 31–60 lead beyond their own output, 61–90 test more scope. It can become their ${midWord("quest")}.`);

  if (circles) {
    const count = countWord(circles.circles.length);
    h(`${capitalize(count)} circles of impact`);
    for (const c of circles.circles) lines.push(`- ${circleName(c.id)}: ${c.hint}`);
  }

  h(headed("coop", `how the ${midWord("party")} works together`));
  for (const t of TEAMING) lines.push(`- ${phaseName(t.id)}: ${t.what}`);
  lines.push(`- ${labelWord("party")} ${midWord("stage", true)}: ${STAGES.map((s) => s.label).join(", ")}.`);

  h(isPlainWord("campaign") ? "The leadership loop" : `The ${midWord("campaign")} loop`);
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

  h(`${labelWord("synergy")} effects`);
  lines.push(
    `- Every pair of strengths has three effects. ${glossed("buff", labelWord("buff"), "at their best")}: what the pair does well. ${glossed("debuff", labelWord("debuff"), "watch for")}: what happens when both run hot. ${glossed("comboMove", labelWord("comboMove"), "how to use it")}: one move for each theme, in a natural order.`,
    `- ${fill("{Crawler:a}")}'s ${midWord("synergy", true)} are the pairs among their top five themes on file, strongest first: the #1 theme and well-known pairs count most.`,
    `- ${fill("{AllianceSynergy:a}")} is the same idea between two ${midWord("crawler", true)}: one top theme from each, different themes.${combo && !isPlainWord("comboMove") ? ` (${combo.game} means only the circle of impact.)` : ""} The ${labelWord("party")} page shows the ${midWord("party")}'s strongest ${midWord("allianceSynergy", true)} and any ${midWord("synergy")} several ${midWord("crawler", true)} share.`,
    isPlainWord("buff")
      ? `- When you describe ${fill("{synergy:a}")}, say what it does ${midWord("buff")}, the ${midWord("debuff")} and ${midWord("comboMove")}, and stay with themes on file.`
      : `- When you describe ${fill("{synergy:a}")} or ${midWord("combo")}, use the ${midWord("buff")}, ${midWord("debuff")} and ${midWord("comboMove")} words, and stay with themes on file.`,
  );

  // A Loot box is a "box" or a "suggestion", as the Skin's word ends; in plain words, a box of one kind is named by its kind.
  const box = (many = false) => midWord("lootBox", many).split(" ").pop()!;
  const Box = (many = false) => capitalize(box(many));
  const kindBox = (k: "alliance" | "quest") => (isPlainWord("lootBox") ? KIND[k].label.toLowerCase() : `${midWord(k)} ${box()}`);
  /** "crawler names", "people's names". */
  const names = isPlainWord("crawler") ? `${midWord("crawler", true)}'s names` : `${midWord("crawler")} names`;
  h(headed("lootBox", `sending suggestions to ${productName()}`, true));
  lines.push(
    `- ${word("lootBox", { many: true, plain: true })} are how you write insights and suggestions back into the app. Add them to ${LOOT_PATH.split("/").pop()} in the same folder. ${productName()} shows each ${box()} where it belongs and the manager claims or tosses it.`,
    `- Only add ${withArticle(box())} when the manager asks for suggestions or agrees to save one. Tell them it's waiting in ${productName()}.`,
    `- File format: {"schemaVersion": 1, "boxes": [ ...boxes... ]}. Re-read the file right before writing, keep every existing ${box()}, and add new ones at the end. If the file doesn't exist, create it.`,
    `- Each ${box()}: {"id", "created", "about", "kind", "title", "text", "themes", "principle"}.`,
    "  - id: unique and never reused, using letters, numbers, dots, dashes, colons or underscores, up to 80 characters. For example gestalt-2026-10-24-priya-1.",
    "  - created: today's date, YYYY-MM-DD.",
    `  - about: ${names} exactly as in roster.json. One name for a single ${midWord("crawler")}, two for ${fill("{alliance:a}")} or ${fill("{allianceSynergy:a}")}, or [] for the whole ${midWord("party")}. ${Box(true)} about anyone not in the roster are left out.`,
    `  - kind: one of ${LOOT_KINDS.map((k) => k.id).join(", ")}.`,
    `  - title: up to ${LOOT_LIMITS.title} characters. text: up to ${LOOT_LIMITS.text} characters, plain text with no markdown or links.`,
    `  - themes: the CliftonStrengths themes it builds on, from their themes on file. principle: ${orList(PRINCIPLE_IDS)}, if one fits; otherwise leave it out. ${productName()} leaves out ${withArticle(box())} that names any other principle.`,
    "- Kinds, where they show and what claiming does:",
  );
  for (const k of LOOT_KINDS) lines.push(`  - ${k.id} (${k.label}): ${k.means} Shows in ${k.place === "lead" ? "Lead" : k.place === "grow" ? "Grow" : labelWord("duel")} on their sheet. ${k.claim}: ${k.claimDoes}`);
  lines.push(`- ${withArticle(kindBox("alliance"), true)} needs exactly two names. ${withArticle(kindBox("quest"), true)} should name one ${midWord("crawler")} and a top theme they'd lead with.`);
  lines.push(`- ${labelWord("rarity")} is set by ${productName()}, never by you:`);
  for (const r of RARITIES) lines.push(`  - ${r.label}: ${r.rule}`);
  lines.push(
    `- ${CLAIMS_PATH.split("/").pop()} holds the manager's decisions: each ${box()} id with "claimed" or "tossed" and a date. Read it, never write it. Don't suggest something the manager tossed again unless they ask.`,
    `- Keep the file under ${LOOT_LIMITS.boxes} ${box(true)}: when it's full, remove the oldest ${box(true)} that are already claimed or tossed.`,
    `- ${Box(true)} follow every rule in this rulebook: ${labelWord("party")}, ${labelWord("guild")} and ${labelWord("crawler")} wording, how people tend to work rather than performance, and no private notes.`,
    activeSkin().flourishes
      ? `- Write title and text as plain, useful advice. ${productName()} adds ${midWord("theSystem")}'s theatrical announcement on top, so don't write announcer lines, jokes or ${midWord("rarity")} hype into ${withArticle(box())}.`
      : "- Write title and text as plain, useful advice, with no jokes or hype.",
    `- Example: {"id": "gestalt-2026-10-24-1", "created": "2026-10-24", "about": ["Alex Rivera"], "kind": "${KIND.duel.id}", "title": "Ask where they want more scope", "text": "Their Strategic and Futuristic pull toward bigger problems. Ask which problem they'd like to own next quarter.", "themes": ["Strategic", "Futuristic"], "principle": ${JSON.stringify(PRINCIPLE_IDS[0] ?? "")}}`,
  );

  // Boss Rooms as a feature's name ("Boss Rooms data"), a room ("Room numbers") and a vignette, in the Skin's words.
  // A game word names the feature by its plural ("Boss Rooms"), the plain word by its singular ("Work scenario").
  const featureMany = !isPlainWord("bossRoom");
  const Rooms = labelWord("bossRoom", featureMany);
  const rooms = midWord("bossRoom", featureMany);
  const room = midWord("anchorRoom").split(" ").pop()!;
  const vignette = (many = false) => midWord("nextVignette", many).split(" ").pop()!;
  /** "loot box", "suggestion"; "loot boxes", "suggestions". */
  const lootBox = (many = false) => (isPlainWord("lootBox") ? box(many) : midWord("lootBox", many));
  const aLootBox = withArticle(lootBox());
  const lootBoxes = lootBox(true);
  const vote2 = `${isPlainWord("vote2") ? "the " : ""}${word("vote2").toLowerCase()}`;
  h(labelWord("bossRoom", true));
  lines.push(
    `- ${fill("{BossRoom:a}")} is a common work situation. The ${midWord("party")} reads it in silence, each ${midWord("crawler")} votes privately for the three strengths it calls on (#1 = 3 points, #2 = 2, #3 = 1), they talk it through with the manager speaking last, and vote again. ${capitalize(room)} numbers come from ${vote2}.`,
    "- The reveal shows the top 3, the domain split (adds to 100), the shift between votes, agreement (Kendall's W: Strong 0.5 or more, Mixed 0.3 to 0.49, Scattered below 0.3, with a warning under 6 voters) and Contested (top two within 5% of the points).",
    `- ${isPlainWord("bestiary") ? labelWord("bestiary") : `The ${labelWord("bestiary")}`} is what the work calls on across sessions (older than two quarters counts half). The gap map compares demand with natural supply (${naturalLabel()}): Covered, Critical gap, Untapped, Low priority. Developed cover (completed ${midWord("quest", true)}) never changes a zone.`,
    `- ${labelWord("matchup")} is private evidence for ${labelWord("lead")}, ${labelWord("support")} and ${labelWord("stretch")}, never a score and never "can't". It needs 6 votes and agreement that isn't Scattered. ${Rooms} data is not for performance reviews, hiring, promotion or pay.`,
    "- Privacy: you may read boss-rooms.json and boss-rooms-totals.json (totals only). Never open boss-sessions.json, and never try to work out who voted what.",
    `- ${labelWord("partyRead")} files (format mordecai.partyread/1) hold totals for one played ${labelWord("session")}: no names, ${midWord("crawler")} IDs, single answers or why text. Read one only when the manager gives it to you as a file. To draft the ${midWord("nextVignette")} from it, press the domain the ${midWord("party")} read least (a blind spot first), never the same domain more than 2 ${vignette(true)} in a row (history.lastPressedDomains), and stop when history.anchorDue is true: the quarterly ${midWord("anchorRoom")} comes first. Leave the draft as ${aLootBox}; the manager approves every ${vignette()}.`,
    `- You can't run a session. You help through ${lootBoxes} with a "room" (the ${room} key, or "" for a new draft) and a "payload". Four ${rooms} kinds:`,
    `  - ${BOSS_LOOT_KINDS.map((k) => `${k.id} (${k.label}): ${k.means}`).join("\n  - ")}`,
    '- room-draft payload: {"title", "category" (customer-escalation, renewal-and-growth, planning-and-priorities, change-and-adoption, conflict-and-alignment, delivery-under-pressure, people-and-growth or ethics-and-trust), "pressures" (up to 3 of time, ambiguity, conflict, resources, failure, opportunity, ethics, change), "happening" (60 to 120 words, ending on a question with "would"), "involved", "stakes", "success", "constraints", "approaches": four {"text", "domain"}, one per domain}. No theme names, no real names, no customer names.',
    `- reference-draft payload: {"top": three {"theme", "reason"}, "phaseNote"}. ${productName()} labels it "Judgment (Gestalt draft, approved by you)".`,
    `- inject-list payload: {"reactions": up to three {"approaches": ["A", ...], "likely": {"inject", "source", "presses"}, "dangerous": {...}}, "counterOptions": four {"text", "domain"}, "merge"}. Each reaction presses the domain its approaches neglect. "likely" is the ${labelWord("normal")} version (first run) and "dangerous" the ${labelWord("heroic")} version (reruns); say ${labelWord("normal")} and ${labelWord("heroic")} to the manager.`,
    '- room-review payload: {"rules": [{"rule": "No right answer", "pass": true, "note"}, {"rule": "Doesn\'t point to one strength", "pass": false, "note"}]}.',
    `- The growth plan names ${labelWord("mentor", true)} (${midWord("crawler", true)} with the theme in their ${naturalLabel()}) and ${labelWord("learner", true)} (ranks ${GROWTH_RANGE}) for each critical gap. ${labelWord("mentor")} is ${withArticle(rooms)} role, different from the ${labelWord("guide")} ${midWord("path")}.${circles ? ` Mentoring someone counts as ${mentoringImpact(circles.mentoring)}.` : ""}`,
    `- Each ${midWord("crawler")}'s ${midWord("bossRoomsRecord")} (their picks against the ${midWord("party")}'s, changes after discussion, approaches, want to lead) is private to the manager and built from boss-sessions.json. Never ask for it or guess it. ${labelWord("matchup")} notes when a ${labelWord("lead")} or ${labelWord("stretch")} fits ${fill("{crawler:a}")}'s ${midWord("path")}, and a poor outcome prompts the manager to check readiness.`,
    "- Form questions: Strength #1, #2 and #3, Why? (one line), Want to lead this?, Most like me, Least like me, What will this situation test next?, How sure are you?, Most useful strength today and One thing to change. Everything after the why is optional.",
    `- Reason tags ${productName()} puts on why lines: customer, people, process, risk, speed, long term, evidence (or untagged). They describe thinking and are private to the manager.`,
    `- ${labelWord("raid")} trees use format mordecai.raid/1 (decision points, branches, ${labelWord("normal")} and ${labelWord("heroic")}, one sequel). Problems arrive as mordecai.importerrors/1 and totals as mordecai.partyread/1.`,
    "- Gestalt never opens boss-sessions.json, in any version.",
    `- ${Rooms} ${box(true)} never name ${fill("{crawler:a}")}. ${productName()} leaves out any that do.`,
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
    `- Each person: {"name", "themes": [{"rank", "theme", "domain"}], "dominantDomain", "dominantDomains", "sharedWithConsent"}, and "identity" once ${productName()} has linked them to Entra ID.`,
    `- themes: in rank order, numbered from 1. ${GALLUP_REPORTS.either}, using the exact theme names and domains listed above.`,
    "- dominantDomain: the leading dominant domain. dominantDomains: every tied dominant domain, leading one first.",
    `- sharedWithConsent: the date (YYYY-MM-DD) they agreed to share their results with the ${midWord("party")}, or "" if they haven't.`,
    // wording-ok: "entra-id" is the saved source id Gestalt must keep as written
    `- identity: who the person is in Entra ID, {"source": "entra-id", "id", "mail"}. ${productName()} writes it when the manager picks them in Entra ID. Keep it exactly as written; never write, change or remove one. Someone you add by name is matched to Entra ID by ${productName()} later.`,
    "- Names match case-insensitively. Updating someone keeps every field of their entry you weren't asked to change, identity included; never create a second entry for the same name.",
    `- Each ${midWord("alliance")} in pairingHistory: {"names": [two names], "date": "YYYY-MM-DD", "status": "active" or "ended"}, optionally "note", "checkIn" and "endedOn" dates. Add new ${midWord("alliance", true)}; don't delete old ones.`,
    `- Never put notes, ${midWord("path", true)}, readiness, recognition or opinions in the roster.`,
  );

  h("Images of CliftonStrengths reports");
  lines.push(
    `- ${productName()} can't read pictures of a report (PNG or JPEG), so it sends the manager to you. When the manager attaches an image, read the ranked themes from it.`,
    "- Before writing anything, show the manager the list you read (rank and theme) and ask them to confirm it.",
    `- Write to roster.json in the format above: exact theme names from the 34 listed, numbered from 1 with no gaps, as ${GALLUP_REPORTS.either}.`,
    "- Never invent a rank you can't read. If a rank or theme is missing or unclear, ask the manager instead of guessing.",
    `- Only add someone who agreed to share their results with the ${midWord("party")}; ask if you aren't sure, and set sharedWithConsent only to a date the manager gives.`,
    `- Then tell the manager to refresh ${productName()} to see the new ${midWord("crawler")}.`,
  );

  h("Privacy");
  lines.push(
    `- ${labelWord("duel")} notes, readiness, ${midWord("path", true)}, recognition counts and the ${midWord("adventureLog")} are private to the manager. They live in manager-notes.json, never in roster.json.`,
    `- Don't open manager-notes.json, and don't infer or reveal private notes. If asked, say they're the manager's own and stay inside ${productName()}.`,
    `- The manager can discuss anyone in their ${midWord("party")} with you. Only include ${fill("{crawler:a}")} in anything meant for other people (a handoff, an introduction, a shared summary) if their sharedWithConsent is set.`,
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
