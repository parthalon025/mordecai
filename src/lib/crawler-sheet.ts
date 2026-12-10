// Crawler sheet: what the crawler page shows about one person, worked out from their
// profile, the roster and what's on file. Pure: the page renders the result.
import { COMPANY_MODEL } from "@/lib/company-model";
import { PRINCIPLE_DOT, leadWithThemes, naturalLeadership, practiceWithThemes } from "@/lib/practices";
import { synergies } from "@/lib/synergy";
import { parseRecipients, prepEmailHtml, type PrepSection, type SheetExtras } from "@/lib/email";
import type { PersonInsights } from "@/lib/insights-store";
import { firstSentence } from "@/lib/report-sections";
import { STATUS_LABEL, checkInPhrase, formatDate, isOverdue, type DevelopmentPlan } from "@/lib/development";
import { READINESS, expectationsFrame, leadColumns, mccForPerson } from "@/lib/leadership";
import { flexFor } from "@/lib/flex";
import { DOMAIN_NEEDS, OPEN_QUESTIONS, PRESSURE_SIGNS, REFLECTION_QUESTIONS, STYLE_HOW, THEME_COACHING, suggestStyle } from "@/lib/coaching";
import { recognitionStyle } from "@/lib/playbook";
import { isNatural } from "@/lib/ranks";
import { openFollowUps, type PersonNotes } from "@/lib/manager-notes";
import { lastTalked, recurringTopics, strainCues } from "@/lib/note-signals";
import { PAST_DAYS, cadencePhrase, type DuelInfo } from "@/lib/duels";
import { pathById, pathName } from "@/lib/paths";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { pairInsights } from "@/lib/partners";
import type { Resolution } from "@/lib/directory";
import { namesMatch } from "@/lib/names";
import type { LinkResult } from "@/lib/roster-write";
import type { QuestDraft } from "@/lib/store";
import { domainCounts, entraOf, firstName, isPartialProfile, type Domain, type Person, type RankedTheme, type Roster } from "@/lib/roster";
import { onSkin, fill } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";

/** Signature themes: the natural Top 5. */
export const SIGNATURE = 5;
/** Ranks a quest may lead with, and the window the domain stats count. */
export const TOP_TEN = 10;
/** How many ally suggestions the sheet lists. */
export const MAX_ALLIES = 3;

/* ---------- Header ---------- */

export interface SheetHeader {
  /** Job title, department and office from the directory, or "". */
  directoryLine: string;
  /**
   * For a Crawler not linked to Entra ID: why (no one, several people or someone already linked has their name, or Entra ID couldn't be
   * reached) and what that costs, with "Pick in Entra ID" as `action` ("" while Entra ID can't be reached). Null for a linked Crawler.
   */
  pickOffer: { text: string; action: string } | null;
  /** "Top N only" when part of their ranking is on file, else "". */
  partialBadge: string;
  consent: string;
  /** More than one crawler, so the switcher shows. */
  canSwitch: boolean;
}

/** The words on "Pick in Entra ID". */
export const PICK_ACTION = "Pick in Entra ID";

function pickOffer(person: Person, roster: Roster, resolution: Resolution | undefined, unreachable: boolean): SheetHeader["pickOffer"] {
  if (person.identity) return null;
  const until = fill("Until you pick who this {crawler} is, their email isn't filled in and Remove can't find their {bossRoom} answers.");
  if (unreachable && !resolution)
    return { text: fill("Couldn't reach Entra ID to find who this {crawler} is. Until they're linked, their email isn't filled in and Remove can't find their {bossRoom} answers."), action: "" };
  if (!resolution) return null;
  if (resolution.status === "ambiguous") return { text: `${resolution.candidates} people in Entra ID have this name. ${until}`, action: PICK_ACTION };
  const exact = resolution.status === "found" && namesMatch(resolution.person.displayName, person.name) ? resolution.person : null;
  if (!exact) return { text: `No one in Entra ID has this name. ${until}`, action: PICK_ACTION };
  // One exact match: the match on read links them, unless another Crawler already holds that person.
  const held = roster.people.some((p) => !namesMatch(p.name, person.name) && entraOf(p)?.id === exact.id);
  return held ? { text: `${fill("The one person in Entra ID with this name is already another {crawler} in your {party}.")} ${until}`, action: PICK_ACTION } : null;
}

/** Why the page's pick wasn't stored, or "" when it was. It never renames the Crawler. */
export function pickRefusal(result: LinkResult, picked: string): string {
  if (result === "taken") return fill`${picked} is already linked to another {crawler} in your {party}.`;
  if (result === "already-linked") return fill("This {crawler} is already linked to Entra ID. Refresh to see who.");
  if (result === "not-found") return fill("This {crawler} is no longer on the roster. Refresh and try again.");
  return "";
}

/** `unreachable`: their lookup failed, so no answer came. */
export function sheetHeader(person: Person, roster: Roster, resolution: Resolution | undefined, unreachable = false): SheetHeader {
  const dir = resolution?.status === "found" ? resolution.person : undefined;
  const consentOn = formatDate(person.consentDate, "MMM d, yyyy");
  return {
    directoryLine: dir && (dir.jobTitle || dir.department) ? [dir.jobTitle, dir.department, dir.office].filter(Boolean).join(" · ") : "",
    pickOffer: pickOffer(person, roster, resolution, unreachable),
    partialBadge: isPartialProfile(person) ? `Top ${person.themes.length} only` : "",
    consent: person.consentDate ? `Shared with consent${consentOn ? ` · ${consentOn}` : ""}` : "No consent recorded",
    canSwitch: roster.people.length > 1,
  };
}

export interface DraftEmail {
  title: string;
  description: string;
  subject: string;
  note: string;
}

/** Asking a crawler with part of their ranking for their full report. */
export function askAll34Email(person: Person, signOff: string): DraftEmail {
  const first = firstName(person.name);
  return {
    title: `Ask ${first} for their full 34`,
    description: `${person.name} has ${person.themes.length} of 34 themes · sent from your Outlook`,
    subject: "Could you share your full CliftonStrengths 34?",
    note: `Hi ${first},\n\nThanks for sharing your Top ${person.themes.length}. If you have your full CliftonStrengths 34 report (or can take it), I'd love to add it so I can match partners and ${fill("{quest:many}", PLAIN)} more precisely.\n\n${signOff}`,
  };
}

/** Their own summary (character sheet), in everyday words. */
export function summaryEmail(person: Person, signOff: string): DraftEmail & { label: string } {
  const first = firstName(person.name);
  return {
    label: `Email ${first}`,
    title: fill`Email ${first} their summary ({characterSheet})`,
    description: `${person.name} · sent from your Outlook`,
    subject: `${first}, your CliftonStrengths development summary`,
    // wording-ok: email to other people
    note: `Hi ${first},\n\nHere's a summary of your top strengths and the development plan we talked about. Let's use it in our next 1:1.\n\n${signOff}`,
  };
}

/** Their own character sheet, in plain words whatever the Skin (it leaves the app): how they lead, how their top themes work together, partnerships. */
export function sheetExtras(person: Person, roster: Roster, path: { label: string; detail: string } | null): SheetExtras {
  return onSkin(PLAIN, () => ({
    practices: naturalLeadership(person, 3).map((f) => leadWithThemes(f)),
    synergies: synergies(person).map((x) => ({ pair: `${x.a} + ${x.b}`, text: x.best })),
    alliances: roster.pairingHistory
      .filter((h) => h.status === "active" && h.names.includes(person.name))
      .map((h) => `${h.names.filter((n) => n !== person.name).join(" and ")}${h.date ? `, since ${formatDate(h.date, "MMMM yyyy")}` : ""}`),
    ...(path ? { path: { label: path.label, detail: path.detail } } : {}),
  }));
}

/* ---------- Lead them ---------- */

/** One way they lead, as a chip: "Speak plainly (Command, Self-Assurance)". */
export interface LeadChip {
  id: string;
  text: string;
  /** "Principle: how it looks day to day", for the chip's tooltip. */
  title: string;
  /** The colour class of its Principle. */
  dot: string;
}

/** One of the company's Principles as it shows for them. */
export interface PrincipleRow {
  id: string;
  label: string;
  dot: string;
  /** It has no Proficiencies: it shows their Themes behind it directly. */
  flat: boolean;
  /** Their Proficiencies under it with the Themes behind each, strongest first; for a flat Principle, their Themes behind it. Empty when nothing on file carries it. */
  carries: string[];
}

export interface LeadershipView {
  /** Their strongest ways to lead, a flat Principle counting as one. */
  natural: LeadChip[];
  /** With more than three Principles: their three strongest first, the rest for "show more". Null when the company has three or fewer (the chips say it). */
  principles: { first: PrincipleRow[]; rest: PrincipleRow[] } | null;
}

export function leadershipView(person: Person): LeadershipView {
  const label = (id: string) => COMPANY_MODEL.principles.find((p) => p.id === id)?.label ?? "";
  const natural = naturalLeadership(person, 3).map((f) => ({
    id: f.id,
    text: leadWithThemes(f),
    title: `${label(f.principle)}: ${f.how}`,
    dot: PRINCIPLE_DOT[f.principle] ?? "",
  }));
  const { first, rest } = COMPANY_MODEL.strongestFirst(COMPANY_MODEL.principleScores(person));
  if (!rest.length) return { natural, principles: null };
  const fits = COMPANY_MODEL.principleFits(person);
  const prof = COMPANY_MODEL.proficiencyFits(person);
  const row = (id: string): PrincipleRow => {
    const fit = fits.find((f) => f.principle.id === id)!;
    const own = prof.filter((f) => f.proficiency.principle === id);
    return {
      id,
      label: fit.principle.label,
      dot: PRINCIPLE_DOT[id] ?? "",
      flat: !own.length,
      carries: own.length
        ? own
            .filter((f) => f.score > 0)
            .sort((a, b) => b.score - a.score)
            .map((f) => practiceWithThemes({ practice: f.proficiency, themes: f.themes }))
        : fit.themes,
    };
  };
  return { natural, principles: { first: first.map((p) => row(p.id)), rest: rest.map((p) => row(p.id)) } };
}

/** The Remove dialog's own words (ADR 0013); what will go, counted from the files, comes from close-out. */
export function removeConfirm(person: Person) {
  return {
    title: fill`Remove ${person.name} from the {party}?`,
    description: "Everything that names them is deleted from your files. It can't be undone.",
    smallPrint: fill("Nothing is kept as an archive. Copies you already exported or emailed are outside {product} and stay where they are. If they come back, add them again with their consent."),
  };
}

/* ---------- Name it, claim it ---------- */

export function signatureThemes(person: Person): { top5: RankedTheme[]; top10: Record<Domain, number> } {
  return { top5: person.themes.filter((t) => t.rank <= SIGNATURE), top10: domainCounts(person.themes, TOP_TEN) };
}

export interface ClaimRow {
  theme: string;
  domain: Domain;
  best: string;
  watch: string;
}

/** At its best and what to watch for, from their own report where imported, otherwise the theme guide. */
export function claimRows(person: Person, insights: PersonInsights | undefined): ClaimRow[] {
  return signatureThemes(person).top5.map((t) => {
    const mine = insights?.themes[t.theme];
    return {
      theme: t.theme,
      domain: t.domain,
      best: mine?.succeed ? firstSentence(mine.succeed) : (THEME_GUIDE[t.theme]?.best ?? ""),
      watch: mine?.blindSpots[0] ? firstSentence(mine.blindSpots[0]) : (THEME_GUIDE[t.theme]?.watch ?? ""),
    };
  });
}

/** Themes past the Top 5, and the toggle's range ("themes 6–34"), or null when there are none. */
export function fullRanking(person: Person): { count: number; rest: RankedTheme[]; range: string } {
  const rest = person.themes.filter((t) => t.rank > SIGNATURE);
  return { count: person.themes.length, rest, range: rest.length ? `themes ${SIGNATURE + 1}–${rest[rest.length - 1]!.rank}` : "" };
}

/* ---------- Aim it ---------- */

export interface QuestForm {
  leadOptions: RankedTheme[];
  partners: Person[];
  emailError: string | null;
  canSave: boolean;
}

export function questForm(person: Person, roster: Roster, draft: DevelopmentPlan, before: DevelopmentPlan, saving: boolean): QuestForm {
  const emailCheck = parseRecipients(draft.email);
  const emailError = draft.email.trim() && (emailCheck.invalid.length > 0 || emailCheck.valid.length !== 1) ? "Enter one valid email address." : null;
  const dirty = JSON.stringify({ ...draft, updatedAt: "" }) !== JSON.stringify({ ...before, updatedAt: "" });
  return {
    leadOptions: person.themes.filter((t) => t.rank <= TOP_TEN),
    partners: roster.people.filter((p) => p.name !== person.name),
    emailError,
    canSave: dirty && draft.goal.trim().length > 0 && !emailError && !saving,
  };
}

/** The plan as saved: trimmed, stamped. */
export function cleanQuest(draft: DevelopmentPlan, now: string): DevelopmentPlan {
  return { ...draft, goal: draft.goal.trim(), approach: draft.approach.trim(), email: draft.email.trim(), keyResult: draft.keyResult.trim(), updatedAt: now };
}

/**
 * The campaign log records events, not every save: a new quest, a status
 * change, or a new goal. Editing the approach or the date adds no line ("").
 */
export function questLogLine(before: DevelopmentPlan, plan: DevelopmentPlan): string {
  const isNew = !before.updatedAt;
  if (!isNew && before.status === plan.status && before.goal.trim() === plan.goal) return "";
  const what = isNew ? "Set" : before.status !== plan.status ? STATUS_LABEL[plan.status] : "Goal changed";
  return `${what}: ${plan.goal}`;
}

/** What the quest form opens with: what's on file, or a loot-box idea laid over it. */
export function questStart(person: Person, plan: DevelopmentPlan | undefined, empty: DevelopmentPlan, directoryMail: string, prefill: QuestDraft | null) {
  const base = plan ?? { ...empty, email: directoryMail };
  const initial = prefill
    ? { ...base, goal: prefill.goal, approach: prefill.approach, leadTheme: prefill.leadTheme || base.leadTheme, status: plan && plan.status === "done" ? ("not-started" as const) : base.status }
    : base;
  const lead = plan?.leadTheme ? person.themes.find((t) => t.theme === plan.leadTheme) : undefined;
  return { base, initial, lead };
}

/* ---------- Allies and tactics ---------- */

export interface AllySuggestions {
  /** Shown instead of the list, when there's nothing to suggest. */
  empty: string;
  items: { key: string; other: Person; detail: string }[];
}

export function allySuggestions(person: Person, roster: Roster): AllySuggestions {
  if (roster.people.length < 2) return { empty: `Partner suggestions need at least two profiles; the roster has ${roster.people.length}.`, items: [] };
  const mine = pairInsights(roster.people, roster.pairingHistory)
    .filter((p) => p.a.name === person.name || p.b.name === person.name)
    .slice(0, MAX_ALLIES);
  if (mine.length === 0) return { empty: `No complementary match for ${firstName(person.name)} on the current roster.`, items: [] };
  return {
    empty: "",
    items: mine.map((s) => {
      const isA = s.a.name === person.name;
      const fits = s.fits.map((f) => (isA ? `${f.a.theme} + ${f.b.theme}` : `${f.b.theme} + ${f.a.theme}`)).join(", ");
      return {
        key: s.key,
        other: isA ? s.b : s.a,
        detail: `${s.axis ? s.axis.label : "Theme fit"}${s.fits.length > 0 ? ` · ${fits}` : ""}${s.timesPaired > 0 ? " · paired before" : ""}`,
      };
    }),
  };
}

export function tacticsLinks(person: Person, roster: Roster): { to: string; label: string }[] {
  const first = firstName(person.name);
  const q = encodeURIComponent(person.name);
  const many = roster.people.length > 1;
  return [
    { to: `/tactics?tab=coaching&person=${q}`, label: `Coaching conversation with ${first}` },
    { to: `/tactics?tab=feedback&person=${q}`, label: `Plan feedback for ${first}` },
    ...(many ? [{ to: `/tactics?tab=friction&a=${q}`, label: `Work through friction with ${first}` }] : []),
    ...(many ? [{ to: `/tactics?tab=newcomer&person=${q}`, label: `${first}'s fit and onboarding buddy` }] : []),
  ];
}

/* ---------- Duel prep ---------- */

export interface DuelPrepInput {
  person: Person;
  plan: DevelopmentPlan | undefined;
  /** For their active Alliances. */
  roster: Roster;
  /** Their imported report text, or none. */
  insights: PersonInsights | undefined;
  /** The Manager's private notes about them (Private). */
  notes: PersonNotes;
  /** The Manager's own Profile, for the Flex line; none when it isn't on file. */
  me: Person | undefined;
  /** Their Duels on the Manager's calendar, or none. */
  calendar: DuelInfo | undefined;
  /** yyyy-MM-dd */
  today: string;
}

type PrepLine = PrepSection["lines"][number];

/** A private line; `strain` marks the possible-strain line, which the page shows in a warning colour. */
export type PrivateLine = PrepLine & { strain?: true };

export interface DuelPrepView {
  /** "Next Duel …", the Quest check-in phrase, or "Prepared …". */
  subtitle: string;
  /** "From your private notes", in a fixed order: shown on screen only, never in the download or email. None when nothing is on file. */
  privateLines: PrivateLine[];
  /**
   * The shared guidance, in order: Lead them this week (or the company's expectations frame), their report's
   * "At their best" and "Thrives when", Focus, Motivate, Recognize, Ask, Watch for. Never holds text from the
   * private notes. No two lines (private ones included) share a sentence, no line is empty, no section is empty.
   */
  sections: PrepSection[];
  /** The prep email: the shared sections only, in plain words. */
  emailHtml(note: string): string;
}

const lowerFirst = (t: string) => (t && /^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

/** A text's sentences, compared without case, runs of spaces or closing punctuation. */
const sentencesOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[.?!]+(?=\s|$)/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/**
 * The texts Duel prep already shows, by sentence: a text repeats one that shares a sentence with it (labels are
 * never compared). `keep` takes a text that is neither empty nor a repeat, and says whether it did.
 */
function shownOnce() {
  const seen = new Set<string>();
  const repeats = (text: string) => !text.trim() || sentencesOf(text).some((s) => seen.has(s));
  return {
    repeats,
    keep: (text: string) => {
      if (repeats(text)) return false;
      sentencesOf(text).forEach((s) => seen.add(s));
      return true;
    },
  };
}

/** What Duel prep shows about one Crawler: the private block first, then the shared guidance, each line once. */
export function duelPrepView(input: DuelPrepInput): DuelPrepView {
  return {
    ...buildPrep(input),
    emailHtml: (note) =>
      onSkin(PLAIN, () => {
        const v = buildPrep(input);
        return prepEmailHtml(input.person.name, v.subtitle, v.sections, note);
      }),
  };
}

function buildPrep({ person, plan, roster, insights, notes, me, calendar, today }: DuelPrepInput): Omit<DuelPrepView, "emailHtml"> {
  const top = person.themes.filter((t) => isNatural(t.rank));
  const dominant = person.dominantDomains[0] ?? top[0]?.domain ?? "Strategic Thinking";
  const overdue = plan ? isOverdue(plan, today) : false;
  const readiness = READINESS.find((r) => r.id === notes.readiness?.level);

  // Focus: the Readiness you set wins over the guess from Quest status, and is never quoted here (it is Private).
  const { style, why } = readiness ? { style: readiness.style, why: fill("Follows the {readiness} you set.") } : suggestStyle(plan, overdue);
  const focus: PrepLine[] = [{ label: `Style: ${style}`, text: `${why} ${STYLE_HOW[style]}` }];
  if (plan?.goal) {
    focus.push({ label: fill("{Quest}"), text: `${plan.goal} (${STATUS_LABEL[plan.status]}${plan.checkIn ? `, check-in ${formatDate(plan.checkIn, "MMM d")}` : ""}${overdue ? ", overdue" : ""})` });
    if (plan.keyResult) focus.push({ label: "Key result", text: plan.keyResult });
  } else {
    focus.push({ label: fill("{Quest}"), text: "None yet. Agree one goal they'll lead with a top theme." });
  }
  const alliances = roster.pairingHistory.filter((h) => h.status === "active" && h.names.includes(person.name));
  if (alliances.length) focus.push({ label: fill("{Alliance:many}"), text: alliances.map((a) => a.names.filter((n) => n !== person.name).join(", ")).join("; ") });
  const flex = me && me.name !== person.name ? flexFor(me, person, readiness?.id ?? null) : null;
  if (flex) focus.push({ label: fill("{Flex}"), text: flex.pulls[0] ? `Your ${flex.pulls[0].mine} and their ${flex.pulls[0].theirs}: ${flex.pulls[0].flex}` : flex.speak });

  const motivate: PrepLine[] = DOMAIN_NEEDS[dominant].map((n) => ({ label: n.need, text: n.move }));
  const recognize: PrepLine[] = top.slice(0, 3).map((t) => ({ label: t.theme, text: THEME_COACHING[t.theme]?.recognize ?? "" }));
  const ask: PrepLine[] = top.slice(0, 2).map((t) => ({ label: t.theme, text: THEME_GUIDE[t.theme]?.ask ?? "" }));
  ask.push({ text: OPEN_QUESTIONS[0]! }, { text: OPEN_QUESTIONS[4]! });
  if (plan?.status === "in-progress") REFLECTION_QUESTIONS.forEach((q) => ask.push({ label: "Check-in", text: q }));
  const watch: PrepLine[] = top.slice(0, 2).map((t) => {
    const fromReport = insights?.themes[t.theme]?.blindSpots[0];
    return { label: t.theme, text: fromReport ? firstSentence(fromReport) : (THEME_GUIDE[t.theme]?.watch ?? "") };
  });
  watch.push({ label: "Under pressure", text: PRESSURE_SIGNS[dominant] });
  const syn = synergies(person, 1)[0];
  if (syn) watch.push({ label: `${syn.a} + ${syn.b}`, text: syn.watch });
  if (top[0]) watch.push({ label: "Drains", text: THEME_COACHING[top[0].theme]?.drains ?? "" });

  const fromReport = (themes: RankedTheme[], part: "succeed" | "thrive", max: number) =>
    themes
      .map((t) => ({ label: t.theme, text: insights?.themes[t.theme]?.[part] }))
      .filter((x): x is { label: string; text: string } => !!x.text)
      .slice(0, max)
      .map((x) => ({ label: x.label, text: firstSentence(x.text) }));

  // Every section but Lead keeps each line once, in display order; Lead then yields to all of them.
  const shown = shownOnce();
  const rest: PrepSection[] = [
    { title: "At their best (their report)", lines: fromReport(top, "succeed", 3) },
    { title: "Thrives when (their report)", lines: fromReport(person.themes.filter((t) => t.rank <= TOP_TEN), "thrive", 2) },
    { title: "Focus", lines: focus },
    { title: "Motivate", lines: motivate },
    { title: "Recognize", lines: recognize },
    { title: "Ask", lines: ask },
    { title: "Watch for", lines: watch },
  ].map((s) => ({ ...s, lines: s.lines.filter((l) => shown.keep(l.text)) }));

  // Lead them this week: one line per Manager expectation, the first of its candidates that doesn't repeat, or none.
  // Built without their Path, so "What they want next" is never a candidate: it would say "Not discussed yet", or leak the Path.
  const rs = recognitionStyle(person);
  const mcc = mccForPerson(person, readiness?.id ?? "", `${rs.label}. ${rs.how}`);
  const columns = leadColumns<PrepLine>(mcc);
  const frame = expectationsFrame();
  const candidates: { list: PrepLine[]; texts: string[] }[] = [
    { list: mcc.model, texts: mcc.model.map((l) => l.text) },
    { list: mcc.coach, texts: mcc.coach.filter((l) => l.label !== "Set readiness").map((l) => (l === mcc.coach[0] ? `${l.label}. ${l.text}` : l.text)) },
    {
      list: mcc.care,
      texts: [
        ...mcc.care.filter((l) => l.label === "Recharge").map((l) => `Help them recharge: ${lowerFirst(l.text)}`),
        ...mcc.care.filter((l) => l.label !== "Recharge" && l.label !== "What they want next").map((l) => l.text),
      ],
    },
  ];
  const lead: PrepLine[] = [];
  for (const c of candidates) {
    const text = c.texts.find((t) => !shown.repeats(t));
    if (text === undefined) continue;
    shown.keep(text);
    const label = frame ? columns.find((col) => c.list.some((l) => col.lines.includes(l)))?.label : undefined;
    lead.push({ ...(label ? { label } : {}), text });
  }
  const sections = [{ title: frame || "Lead them this week", lines: lead }, ...rest].filter((s) => s.lines.length);

  // The private block: a line that repeats a shared one, or an earlier private one, leaves the block, never the guidance.
  const last = notes.notes[0];
  const path = pathById(notes.path?.id);
  const talked = lastTalked(notes);
  const topics = recurringTopics(notes, person.name);
  const strain = strainCues(notes, today);
  const cadence = cadencePhrase(calendar?.cadenceDays);
  const privateLines: PrivateLine[] = [
    ...openFollowUps(notes).map((o) => ({ label: "Follow up", text: o.item.text })),
    ...(last?.quest ? [{ label: fill`{Quest} last time (${formatDate(last.date, "MMM d")})`, text: last.quest }] : []),
    ...(path ? [{ label: "Their path", text: `${pathName(path)}. Ask what energized them and what drained them since you last talked.` }] : []),
    ...(readiness ? [{ label: fill("{Readiness}"), text: readiness.label }] : []),
    ...(talked ? [{ label: `Last time (${formatDate(talked.date, "MMM d")})`, text: talked.text }] : []),
    ...(topics.length ? [{ label: "Comes up often", text: `${topics.map((t) => fill`${t.word} (${t.notes} {duel:many})`).join(", ")}. Ask what's changed.` }] : []),
    ...(strain.length
      ? [{ label: "Possible strain", text: `you wrote ${strain.map((x) => `"${x.cue}" (${formatDate(x.date, "MMM d")})`).join(", ")}. Ask how they're doing, really.`, strain: true as const }]
      : []),
    ...(calendar
      ? [{
          label: "From your calendar",
          text: `${calendar.next ? fill`next {duel} ${formatDate(calendar.next, "EEE, MMM d · h:mm a")}` : fill("no {duel} booked in the next two weeks")}${
            calendar.count60 ? `; ${calendar.count60} in the last ${PAST_DAYS} days${cadence ? `, ${cadence}` : ""}` : ""
          }.`,
        }]
      : []),
  ].filter((l) => shown.keep(l.text));

  const subtitle = calendar?.next
    ? fill`Next {duel} ${formatDate(calendar.next, "EEE, MMM d · h:mm a")}`
    : plan?.checkIn && plan.status !== "done"
      ? `${checkInPhrase(plan)} ${formatDate(plan.checkIn, "EEE, MMM d")}`
      : `Prepared ${formatDate(today, "EEE, MMM d")}`;
  return { subtitle, privateLines, sections };
}
