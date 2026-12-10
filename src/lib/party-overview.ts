// Party overview: what the overview page shows about the whole party (or one guild),
// worked out from the roster, quests, guilds and the directory. Pure: the page renders it.
import type { DirectoryTeam } from "@/lib/directory-team";
import type { DirectoryPerson, OrgMember, Resolution } from "@/lib/directory";
import type { Guild } from "@/lib/guilds";
import { nameKey } from "@/lib/names";
import { isOverdue, type DevelopmentPlan } from "@/lib/development";
import { DOMAINS, DOMAIN_THEMES, THEME_DOMAIN, domainCounts, firstName, isPartialProfile, type Domain, type Person } from "@/lib/roster";
import { COMPANY_MODEL, SHOWN_FIRST, type Principle } from "@/lib/company-model";
import { principleShares } from "@/lib/leadership";
import { PRINCIPLE_DOT, partyPractices } from "@/lib/practices";
import { fill, productName } from "@/lib/skin";
import { BLIND_SPOT_SHARE, DOMINANT_SHARE, OVERLAP_RISK, safetyPrompts, teamingPrompts, type TeamStage, type TeamingPhase } from "@/lib/coaching";
import { coopRoles, type Role } from "@/lib/roles";
import { THEME_GUIDE } from "@/lib/theme-guide";
import { PLAIN } from "@/lib/skins";

/** Natural themes (Top 5) and the "top 10" window the common-strengths table counts. */
export const TOP_FIVE = 5;
export const TOP_TEN = 10;
/** Rows the common-strengths table shows before "Show all". */
export const COMMON_SHOWN = 8;
/** Guild badges shown after a member's name before "+N". */
export const BADGES_SHOWN = 3;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/* ---------- Hero ---------- */

export function questStats(plans: DevelopmentPlan[]): { active: number; overdue: number } {
  return { active: plans.filter((p) => p.status !== "done").length, overdue: plans.filter((p) => isOverdue(p)).length };
}

export interface BalanceRow {
  d: Domain;
  total: number;
  /** Share of all Top-5 themes, 0–100. */
  pct: number;
  /** First names with the most Top-5 themes in this domain; empty when nobody has any. */
  leaders: string[];
}

export function domainBalance(people: Person[]): BalanceRow[] {
  const rows = DOMAINS.map((d) => {
    const counts = people.map((p) => ({ p, n: domainCounts(p.themes, TOP_FIVE)[d] }));
    const total = counts.reduce((s, c) => s + c.n, 0);
    const max = Math.max(0, ...counts.map((c) => c.n));
    const leaders = max > 0 ? counts.filter((c) => c.n === max).map((c) => firstName(c.p.name)) : [];
    return { d, total, leaders };
  });
  const sum = Math.max(1, rows.reduce((s, r) => s + r.total, 0));
  return rows.map((r) => ({ ...r, pct: (r.total / sum) * 100 }));
}

export interface MemberGroup {
  key: string;
  guild: Guild | null;
  label: string;
  members: Person[];
}

/** Members grouped by the other guilds they're in, then everyone in none; empty groups dropped. */
export function guildGroups(people: Person[], guilds: Guild[]): MemberGroup[] {
  return [
    ...guilds.map((g) => ({ key: g.key, guild: g as Guild | null, label: g.name, members: people.filter((p) => g.members.includes(p.name)) })),
    { key: "none", guild: null, label: fill("Not in {guild:a}"), members: people.filter((p) => !guilds.some((g) => g.members.includes(p.name))) },
  ].filter((grp) => grp.members.length > 0);
}

/** Small guild badges after a member's name: up to three, then "+N". */
export function memberGuilds(guilds: Guild[]) {
  const names = guilds.map((g) => g.name).join(", ");
  return {
    shown: guilds.slice(0, BADGES_SHOWN),
    more: Math.max(0, guilds.length - BADGES_SHOWN),
    title: `${fill("{Guild:many}")}: ${names}`,
    srText: `(${fill(guilds.length === 1 ? "{guild}" : "{guild:many}")}: ${names})`,
  };
}

/* ---------- Common strengths ---------- */

export interface CommonRow {
  theme: string;
  domain: Domain;
  top5: number;
  top10: number;
  total: number;
}

/** How many people have each theme in their Top 5 and in ranks 6–10, most common first. */
export function commonStrengths(people: Person[]): CommonRow[] {
  const map = new Map<string, { top5: number; top10: number }>();
  for (const p of people)
    for (const t of p.themes) {
      if (t.rank > TOP_TEN) continue;
      const c = map.get(t.theme) ?? { top5: 0, top10: 0 };
      if (t.rank <= TOP_FIVE) c.top5 += 1;
      else c.top10 += 1;
      map.set(t.theme, c);
    }
  return [...map.entries()]
    .map(([theme, c]) => ({ theme, domain: THEME_DOMAIN[theme]!, ...c, total: c.top5 + c.top10 }))
    .sort((a, b) => b.total - a.total || b.top5 - a.top5 || a.theme.localeCompare(b.theme));
}

/* ---------- Quest log ---------- */

export interface QuestGroup {
  keyResult: string;
  plans: DevelopmentPlan[];
  done: number;
  /** Accessible label for the done count. */
  doneLabel: string;
}

/** The party's quests: overdue first, done last, then by check-in; grouped by key result ("" last). */
export function questLog(plans: DevelopmentPlan[], people: Person[]): QuestGroup[] {
  const sorted = plans
    .filter((p) => people.some((x) => x.name === p.person))
    .sort(
      (a, b) =>
        Number(isOverdue(b)) - Number(isOverdue(a)) ||
        Number(a.status === "done") - Number(b.status === "done") ||
        (a.checkIn || "9999").localeCompare(b.checkIn || "9999"),
    );
  const groups = new Map<string, DevelopmentPlan[]>();
  for (const p of sorted) {
    const k = p.keyResult.trim();
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.entries()]
    .sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0])))
    .map(([keyResult, ps]) => {
      const done = ps.filter((x) => x.status === "done").length;
      return { keyResult, plans: ps, done, doneLabel: `${done} of ${ps.length} ${fill("{quest:many}")} done` };
    });
}

export function questLine(p: DevelopmentPlan): string {
  return `${p.leadTheme ? `Leading with ${p.leadTheme}` : "No lead theme"}${p.goal ? ` · ${p.goal}` : ""}`;
}

/* ---------- Coverage: Entra ID party vs. roster ---------- */

export interface Coverage {
  /** Directory id of the org guild's lead, when an org guild is open. */
  guildLead: string;
  /** What "Level" is measured against, or "" before the directory answers. */
  scope: string;
  members: DirectoryPerson[];
  covered: DirectoryPerson[];
  missing: DirectoryPerson[];
  pct: number;
  missingMail: string[];
}

export function partyCoverage(people: Person[], team: DirectoryTeam | null, guild: Guild | undefined, resolved: Iterable<Resolution | undefined>): Coverage {
  const rosterIds = new Set<string>();
  const rosterNames = new Set(people.map((p) => nameKey(p.name)));
  for (const r of resolved) if (r?.status === "found") rosterIds.add(r.person.id);
  // An org guild covers its lead's organization; the whole party covers everyone.
  const guildLead = guild?.kind === "org" ? guild.key.slice(4) : "";
  const members = guildLead && team?.org ? team.org.filter((m) => m.leadId === guildLead) : (team?.members ?? []);
  const covered = members.filter((m) => rosterIds.has(m.id) || rosterNames.has(nameKey(m.displayName)));
  const missing = members.filter((m) => !covered.includes(m));
  return {
    guildLead,
    scope: !team
      ? ""
      : guildLead
        ? `${guild!.lead}'s organization`
        : team.source === "org"
          ? "your whole organization"
          : team.source === "reports"
            ? "your direct reports"
            : `${team.ownerName}'s ${fill("{party}")}`,
    members,
    covered,
    missing,
    pct: members.length ? Math.round((covered.length / members.length) * 100) : 0,
    missingMail: missing.map((m) => m.mail).filter(Boolean),
  };
}

export interface DraftEmail {
  label: string;
  title: string;
  description: string;
  subject: string;
  note: string;
}

export function recruitEmail(missing: number, signOff: string): DraftEmail {
  return {
    label: `Recruit ${missing}`,
    title: fill("Recruit {crawler:many} to share their strengths"),
    description: `${count(missing, "person", "people")} without a profile · sent from your Outlook`,
    subject: "Please share your CliftonStrengths results",
    // wording-ok: email to other people
    note: `Hi all,\n\nI'm building a picture of our team's strengths so we can pair people up and plan development around what each of us does best. Could you share your CliftonStrengths results by the end of the month?\n\n${signOff}`,
  };
}

/** Missing profiles across a whole organization, grouped by which of your direct reports they sit under. */
export function orgMissing(missing: DirectoryPerson[], org: OrgMember[], leads: DirectoryPerson[]): { key: string; label: string; people: DirectoryPerson[] }[] {
  const byId = new Map(org.map((m) => [m.id, m]));
  const managers = new Set(org.map((m) => m.managerId));
  const groups = new Map<string, DirectoryPerson[]>();
  for (const m of missing) {
    const o = byId.get(m.id);
    // Direct reports who don't manage anyone sit together under "Your direct reports".
    const key = o && managers.has(o.leadId) ? o.leadId : "";
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const label = (key: string) => (key ? `${leads.find((l) => l.id === key)?.displayName ?? "Unknown"}'s organization` : "Your direct reports");
  return [...groups.keys()]
    .sort((a, b) => (a === "" ? -1 : b === "" ? 1 : label(a).localeCompare(label(b))))
    .map((key) => ({ key, label: label(key), people: groups.get(key)! }));
}

/* ---------- Partial profiles ---------- */

export const partialProfiles = (people: Person[]) => people.filter(isPartialProfile);

export function askAll34Email(partial: number, mail: number, signOff: string): DraftEmail {
  return {
    label: `Ask ${mail} for All 34`,
    title: "Ask for the full CliftonStrengths 34",
    description: `${partial} ${fill(partial === 1 ? "{crawler} has" : "{crawler:many} have")} only part of their ranking · sent from your Outlook`,
    subject: "Could you share your full CliftonStrengths 34?",
    note: `Hi all,\n\nThanks for sharing your top themes. If you have your full CliftonStrengths 34 report (or can take it), I'd love to add it so I can match partners and ${fill("{quest:many}", PLAIN)} more precisely.\n\n${signOff}`,
  };
}

/* ---------- Sharing the overview ---------- */

/** Everyone's address: from the directory, else the email on their quest. */
export function partyMail(people: Person[], resolvedOf: (name: string) => Resolution | undefined, plans: DevelopmentPlan[]): string[] {
  return people
    .map((p) => {
      const r = resolvedOf(p.name);
      return (r?.status === "found" && r.person.mail) || plans.find((x) => x.person === p.name)?.email || "";
    })
    .filter(Boolean);
}

export function overviewEmail(people: Person[], guild: Guild | undefined, signOff: string): DraftEmail & { fileName: string } {
  return {
    label: fill(guild ? "Email {guild}" : "Email {party}"),
    title: guild ? `Email the ${guild.name} overview` : fill("Email the {party} overview"),
    description: `${count(people.length, "profile", "profiles")} · sent from your Outlook`,
    // wording-ok: email to other people
    subject: guild ? `${guild.name}: our CliftonStrengths overview` : "Our team's CliftonStrengths overview",
    // wording-ok: email to other people
    note: `Hi team,\n\nHere's a snapshot of our strengths as a team: where we're strongest, where we complement each other, and where we can lean on partners.\n\n${signOff}`,
    // A download leaves the app, so it is named in plain words.
    fileName: guild ? `${productName(PLAIN)} ${guild.name} overview` : fill("{product} {party} overview", PLAIN),
  };
}

/* ---------- Leadership principles in this Party ---------- */

/** One Principle's column: its share of the Party's leadership, whose strongest it is, and who carries it. */
export interface PrincipleColumn {
  id: string;
  label: string;
  dot: string;
  /** Share of the Party's Principle scores, 0–100. */
  pct: number;
  /** First names of the Crawlers whose Strongest principle it is. */
  strongestFor: string[];
  /** It has no Proficiencies: its carriers show directly. */
  flat: boolean;
  /** Its Proficiencies with the first names of the Crawlers who carry each naturally, strongest first. */
  proficiencies: { id: string; label: string; how: string; carriers: string[] }[];
  /** For a flat Principle, the first names of the Crawlers who carry it naturally, strongest first. */
  carriers: string[];
}

export interface PartyPrinciples {
  /** Grid columns on wider screens: one per Principle, up to three, so no column is left empty. */
  columns: number;
  /** Every Principle in the company file's order, or with more than three the Party's three strongest. */
  first: PrincipleColumn[];
  /** The rest, for "show more". */
  rest: PrincipleColumn[];
  /** The Principle the Party carries least. */
  lightest: Principle;
}

export function partyPrinciples(people: Person[]): PartyPrinciples {
  const party = principleShares(people);
  const practices = partyPractices(people);
  const byScore = (id: string) =>
    people
      .map((p) => ({ p, score: COMPANY_MODEL.principleScores(p)[id] ?? 0 }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
      .map((x) => firstName(x.p.name));
  const column = (pr: Principle): PrincipleColumn => {
    const own = COMPANY_MODEL.proficienciesOf(pr.id);
    return {
      id: pr.id,
      label: pr.label,
      dot: PRINCIPLE_DOT[pr.id] ?? "",
      pct: Math.round(party.share[pr.id]! * 100),
      strongestFor: party.champions[pr.id]!.map((p) => firstName(p.name)),
      flat: !own.length,
      proficiencies: own.map((x) => ({
        id: x.id,
        label: x.label,
        how: x.how,
        carriers: practices.find((r) => r.practice.id === x.id)!.carriers.map((c) => firstName(c.person.name)),
      })),
      carriers: own.length ? [] : byScore(pr.id),
    };
  };
  const { first, rest } = COMPANY_MODEL.strongestFirst(party.share);
  return {
    columns: Math.min(COMPANY_MODEL.principles.length, SHOWN_FIRST),
    first: first.map(column),
    rest: rest.map(column),
    lightest: COMPANY_MODEL.principles.find((p) => p.id === party.lightest)!,
  };
}

/* ---------- Party insights ---------- */

/** Party insights wait until the people on screen hold at least this many Profiles. */
export const INSIGHTS_MIN_PROFILES = 3;
/** A theme in the top 10 of at least this share of the people (and two or more of them) may be an overused strength. */
export const OVERLAP_SHARE = 0.5;

export interface InsightsWaiting {
  state: "waiting";
  /** Profiles on screen: people with at least one ranked theme. */
  profiles: number;
  needed: number;
  more: number;
  sentence: string;
}

export interface InsightsReady {
  state: "ready";
  /** People the insights are drawn from. */
  n: number;
  /** Each Domain's share of the Top 5 themes, 0–1. */
  share: Record<Domain, number>;
  /** Domains below the blind-spot share. */
  gaps: Domain[];
  /** Themes no one has in their top 10, by Domain. */
  missing: { d: Domain; themes: string[] }[];
  /** Themes shared by at least half the people (two or more), most shared first. */
  overlaps: { theme: string; c: number; risk: string }[];
  /** Domains at or above the dominant share. */
  pressured: Domain[];
  safety: string[];
  teaming: Record<TeamingPhase, string>;
  roles: Record<TeamingPhase, Role | null>;
}

/** A Profile counts toward the insights when it holds at least one ranked theme (a hand-edited roster entry may hold none). */
const hasProfile = (p: Person) => p.themes.length > 0;

/** What Party insights show for the people on screen (the Party, or the Guild in scope): a waiting note below INSIGHTS_MIN_PROFILES Profiles, otherwise the insights. */
export function partyInsights(people: Person[], stage: TeamStage | ""): InsightsWaiting | InsightsReady {
  const profiles = people.filter(hasProfile).length;
  if (profiles < INSIGHTS_MIN_PROFILES) {
    const more = INSIGHTS_MIN_PROFILES - profiles;
    return {
      state: "waiting",
      profiles,
      needed: INSIGHTS_MIN_PROFILES,
      more,
      sentence: fill(
        `{Party} insights start at ${INSIGHTS_MIN_PROFILES} {profile:many}. ${more === 1 ? "Add one more {profile} to see them." : `Add ${more} more {profile:many} to see them.`}`,
      ),
    };
  }
  const n = people.length;
  const count = new Map<string, number>();
  for (const p of people) for (const t of p.themes) if (t.rank <= TOP_TEN) count.set(t.theme, (count.get(t.theme) ?? 0) + 1);
  const top5 = DOMAINS.map((d) => ({ d, total: people.reduce((s, p) => s + domainCounts(p.themes, TOP_FIVE)[d], 0) }));
  const sum = Math.max(1, top5.reduce((s, x) => s + x.total, 0));
  const share = Object.fromEntries(top5.map((x) => [x.d, x.total / sum])) as Record<Domain, number>;
  return {
    state: "ready",
    n,
    share,
    gaps: DOMAINS.filter((d) => share[d] < BLIND_SPOT_SHARE),
    missing: DOMAINS.map((d) => ({ d, themes: DOMAIN_THEMES[d].filter((t) => !count.get(t)) })).filter((x) => x.themes.length),
    overlaps: [...count.entries()]
      .filter(([, c]) => c >= 2 && c / n >= OVERLAP_SHARE)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([theme, c]) => ({ theme, c, risk: OVERLAP_RISK[theme] ?? THEME_GUIDE[theme]?.watch ?? "" })),
    pressured: DOMAINS.filter((d) => share[d] >= DOMINANT_SHARE),
    safety: safetyPrompts(share),
    teaming: teamingPrompts(share, stage, n),
    roles: coopRoles(people),
  };
}
