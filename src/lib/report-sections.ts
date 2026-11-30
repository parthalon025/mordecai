import { THEME_DOMAIN } from "@/lib/roster";

// Pulls the per-theme sections Gallup writes into a CliftonStrengths report:
// "How you can thrive", "Why your <theme> is unique" (personalized),
// "Why you succeed using <theme>", "Take action to maximize your potential"
// and "Watch out for blind spots". Missing sections stay empty.

export interface ThemeSections {
  thrive: string;
  unique: string;
  succeed: string;
  actions: string[];
  blindSpots: string[];
}

const THEMES = Object.keys(THEME_DOMAIN);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// PDF text can split headings mid-word ("STR ATEGIC"), so allow a space between letters.
const loose = (s: string) =>
  s
    .toUpperCase()
    .split("")
    .map((ch) => (ch === " " ? "\\s+" : `${esc(ch)}\\s?`))
    .join("");

const THEME_ALT = THEMES.map((t) => loose(t)).join("|");
const H_THRIVE = loose("HOW YOU CAN THRIVE");
const H_UNIQUE = `${loose("WHY YOUR")}\\s+(?:${THEME_ALT})\\s+${loose("IS UNIQUE")}`;
const H_SUCCEED = `${loose("WHY YOU SUCCEED USING")}\\s+(?:${THEME_ALT})`;
const H_ACTION = loose("TAKE ACTION TO MAXIMIZE YOUR POTENTIAL");
const H_BLIND = loose("WATCH OUT FOR BLIND SPOTS");
const ANY_HEADING = new RegExp(`(${H_THRIVE})|(${H_UNIQUE})|(${H_SUCCEED})|(${H_ACTION})|(${H_BLIND})`, "g");
// Start of a theme block: "4. Focus® HOW YOU CAN THRIVE"
const BLOCK = new RegExp(`(\\d{1,2})\\.\\s*(${THEMES.map(esc).join("|")})\\s*[®™]?\\s*${H_THRIVE}`, "g");

function clean(raw: string): string {
  return raw
    .split(/\r?\n/)
    .filter(
      (l) =>
        !/\|\s*\d{2}-\d{2}-\d{4}\s*$/.test(l) && // "NAME | 01-15-2026" footer
        !/^\s*StrengthsFinder[®™]?\s*$/.test(l) &&
        !/Copyright\s*©/i.test(l) &&
        !/These Strengths Insights are personalized/i.test(l) &&
        !/^\s*(STRATEGIC THINKING|EXECUTING|INFLUENCING|RELATIONSHIP BUILDING)\s*$/.test(l),
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function bullets(text: string): string[] {
  return text
    .split("•")
    .map((b) => b.trim())
    .filter((b) => b.length > 3);
}

/** Sections for each theme found in the report, keyed by theme name. */
export function parseReportSections(pages: string[]): Record<string, ThemeSections> {
  const all = pages.join("\n");
  const starts = [...all.matchAll(BLOCK)].map((m) => ({ theme: m[2]!, index: m.index! }));
  const out: Record<string, ThemeSections> = {};
  starts.forEach((s, i) => {
    if (out[s.theme]) return;
    const end = i + 1 < starts.length ? starts[i + 1]!.index : all.length;
    let block = all.slice(s.index, end);
    // stop at the full ranked list that follows the top-10 pages
    const listAt = block.search(/\b11\.\s*\S+\s+12\.\s*\S+/);
    if (listAt > 0) block = block.slice(0, listAt);
    const secs: ThemeSections = { thrive: "", unique: "", succeed: "", actions: [], blindSpots: [] };
    const hits = [...block.matchAll(ANY_HEADING)];
    hits.forEach((h, j) => {
      const from = h.index! + h[0].length;
      const to = j + 1 < hits.length ? hits[j + 1]!.index! : block.length;
      const body = block.slice(from, to);
      if (h[1]) secs.thrive = clean(body);
      else if (h[2]) secs.unique = clean(body);
      else if (h[3]) secs.succeed = clean(body);
      else if (h[4]) secs.actions = bullets(clean(body));
      else if (h[5]) secs.blindSpots = bullets(clean(body));
    });
    if (secs.thrive || secs.unique || secs.succeed || secs.actions.length || secs.blindSpots.length) out[s.theme] = secs;
  });
  return out;
}

/** First sentence (or first ~220 characters) of a passage, for short excerpts. */
export function firstSentence(text: string): string {
  const m = /^(.{20,260}?[.!?])(\s|$)/.exec(text);
  return m ? m[1]! : text.slice(0, 220).trim();
}
