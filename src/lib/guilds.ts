import { nameKey, namesMatch } from "@/lib/names";
import { mutateJson, readJson } from "@/lib/drive";
import { isPhotoId, isSafeBadgeImage } from "@/lib/badge-image";
import { newId } from "@/lib/manager-notes";
import type { TeamStage } from "@/lib/coaching";
import type { DirectoryPerson, OrgMember } from "@/lib/directory";
import type { Pairing, Person, Roster } from "@/lib/roster";
import { fill } from "@/lib/skin";

// Guilds: groups of crawlers inside the party. Two kinds:
//  - org guilds come from the organization chart: everyone under one of your
//    direct reports who manages people (only when "Whole organization" is on);
//  - tag guilds are made by the manager (an account, pod, project...).
// Each guild gets the same views as the whole party. Kept in its own file so
// Gestalt's roster is never touched.
export const GUILDS_PATH = "/Team Strengths Tracker/guilds.json";

export interface TagGuild {
  id: string;
  name: string;
  /** Roster names. */
  members: string[];
  stage: TeamStage | "";
  /** "icon:<key>" from the badge list, or "file:<id>" for an uploaded photo kept in guild-badges/. */
  badge: string;
  createdOn: string;
}

export const DEFAULT_TAG_BADGE = "icon:flag";
export const DEFAULT_ORG_BADGE = "icon:network";

/** Splits a stored badge; anything unrecognized or unsafe falls back to the banner icon. */
export function parseBadge(badge: string): { kind: "icon" | "text" | "img" | "file"; value: string } {
  // "img:" is an unsaved preview in the picker; saved photos are "file:".
  if (badge.startsWith("img:") && isSafeBadgeImage(badge.slice(4))) return { kind: "img", value: badge.slice(4) };
  if (badge.startsWith("file:") && isPhotoId(badge.slice(5))) return { kind: "file", value: badge.slice(5) };
  if (badge.startsWith("text:") && badge.length > 5) return { kind: "text", value: badge.slice(5, 5 + 16) };
  if (badge.startsWith("icon:") && /^[a-z0-9-]{1,24}$/.test(badge.slice(5))) return { kind: "icon", value: badge.slice(5) };
  return { kind: "icon", value: "flag" };
}

const cleanBadge = (v: unknown, fallback: string) => {
  const s = typeof v === "string" ? v : "";
  if (s.startsWith("file:")) return isPhotoId(s.slice(5)) ? s : fallback;
  return s.startsWith("icon:") || (s.startsWith("text:") && s.length > 5) ? s.slice(0, 40) : fallback;
};

interface GuildsFile {
  version: 1;
  guilds: TagGuild[];
  /** Team stage per org guild, keyed by the lead's directory id. */
  orgStages: Record<string, TeamStage>;
  /** Badge per org guild, keyed by the lead's directory id. */
  orgBadges: Record<string, string>;
}

const EMPTY: GuildsFile = { version: 1, guilds: [], orgStages: {}, orgBadges: {} };
const STAGE_IDS = ["forming", "storming", "norming", "performing"];
const asStage = (v: unknown): TeamStage | "" => (STAGE_IDS.includes(String(v)) ? (v as TeamStage) : "");
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function normalize(raw: unknown): GuildsFile {
  const o = (raw ?? {}) as Record<string, unknown>;
  const guilds = Array.isArray(o.guilds)
    ? o.guilds
        .map((g) => {
          const x = (g ?? {}) as Record<string, unknown>;
          return {
            id: str(x.id) || newId(),
            name: str(x.name),
            members: Array.isArray(x.members) ? [...new Set(x.members.map(str).filter(Boolean))] : [],
            stage: asStage(x.stage),
            badge: cleanBadge(x.badge, DEFAULT_TAG_BADGE),
            createdOn: str(x.createdOn),
          };
        })
        .filter((g) => g.name)
    : [];
  const orgStages: Record<string, TeamStage> = {};
  if (o.orgStages && typeof o.orgStages === "object") {
    for (const [k, v] of Object.entries(o.orgStages as Record<string, unknown>)) {
      const st = asStage(v);
      if (st) orgStages[k] = st;
    }
  }
  const orgBadges: Record<string, string> = {};
  if (o.orgBadges && typeof o.orgBadges === "object") {
    for (const [k, v] of Object.entries(o.orgBadges as Record<string, unknown>)) orgBadges[k] = cleanBadge(v, DEFAULT_ORG_BADGE);
  }
  return { version: 1, guilds, orgStages, orgBadges };
}

export interface GuildsData {
  guilds: TagGuild[];
  orgStages: Record<string, TeamStage>;
  orgBadges: Record<string, string>;
}

export async function fetchGuilds(): Promise<GuildsData> {
  const f = normalize(await readJson<unknown>(GUILDS_PATH, EMPTY));
  return { guilds: f.guilds, orgStages: f.orgStages, orgBadges: f.orgBadges };
}

function change(fn: (f: GuildsFile) => GuildsFile): Promise<void> {
  return mutateJson<unknown>(GUILDS_PATH, EMPTY, (cur) => fn(normalize(cur)));
}


export function guildNameTaken(guilds: TagGuild[], name: string, exceptId?: string): boolean {
  return guilds.some((g) => g.id !== exceptId && namesMatch(g.name, name));
}

export function createGuild(name: string, members: string[], today: string, badge = DEFAULT_TAG_BADGE): Promise<string> {
  const id = newId();
  return change((f) => {
    if (guildNameTaken(f.guilds, name)) throw new Error(fill("{Guild:a} with that name already exists."));
    return { ...f, guilds: [...f.guilds, { id, name: name.trim(), members, stage: "", badge, createdOn: today }] };
  }).then(() => id);
}

export function updateGuild(id: string, patch: Partial<Pick<TagGuild, "name" | "members" | "stage" | "badge">>): Promise<void> {
  return change((f) => {
    if (patch.name !== undefined && guildNameTaken(f.guilds, patch.name, id)) throw new Error(fill("{Guild:a} with that name already exists."));
    return { ...f, guilds: f.guilds.map((g) => (g.id === id ? { ...g, ...patch, name: (patch.name ?? g.name).trim() } : g)) };
  });
}

export function setGuildMember(id: string, name: string, member: boolean): Promise<void> {
  return change((f) => ({
    ...f,
    guilds: f.guilds.map((g) =>
      g.id !== id
        ? g
        : { ...g, members: member ? [...g.members.filter((m) => !namesMatch(m, name)), name] : g.members.filter((m) => !namesMatch(m, name)) },
    ),
  }));
}

export function deleteGuild(id: string): Promise<void> {
  return change((f) => ({ ...f, guilds: f.guilds.filter((g) => g.id !== id) }));
}

export function setOrgStage(leadId: string, stage: TeamStage | ""): Promise<void> {
  return change((f) => {
    const orgStages = { ...f.orgStages };
    if (stage) orgStages[leadId] = stage;
    else delete orgStages[leadId];
    return { ...f, orgStages };
  });
}

export function setOrgBadge(leadId: string, badge: string): Promise<void> {
  return change((f) => ({ ...f, orgBadges: { ...f.orgBadges, [leadId]: badge } }));
}

/** Remove (ADR 0013): how many tag guilds these people have a place in. What removeFromAllGuilds takes them out of. */
export async function guildsNaming(names: readonly string[]): Promise<number> {
  return (await fetchGuilds()).guilds.filter((g) => g.members.some((m) => names.some((x) => namesMatch(x, m)))).length;
}

/** Drop a removed crawler from every tag guild. */
export function removeFromAllGuilds(name: string): Promise<void> {
  return change((f) => ({ ...f, guilds: f.guilds.map((g) => ({ ...g, members: g.members.filter((m) => !namesMatch(m, name)) })) }));
}

/* ---------- Resolved guilds (what the UI uses) ---------- */

export interface Guild {
  /** "tag:<id>" or "org:<directory id of the lead>". */
  key: string;
  kind: "tag" | "org";
  name: string;
  /** Roster names in this guild. */
  members: string[];
  stage: TeamStage | "";
  badge: string;
  /** Org guilds: the lead's name and how many people are in their organization. */
  lead?: string;
  orgSize?: number;
}

/**
 * Org guilds: one per direct report who manages people. Members are the lead
 * plus everyone under them who has a profile.
 */
export function orgGuilds(
  people: Person[],
  org: OrgMember[],
  directReports: DirectoryPerson[],
  orgStages: Record<string, TeamStage>,
  idByName: Map<string, string>,
  orgBadges: Record<string, string> = {},
): Guild[] {
  const byId = new Map(org.map((m) => [m.id, m]));
  const managers = new Set(org.map((m) => m.managerId));
  const out: Guild[] = [];
  for (const lead of directReports) {
    if (!managers.has(lead.id)) continue;
    const inOrg = org.filter((m) => m.leadId === lead.id);
    const ids = new Set(inOrg.map((m) => m.id));
    const names = new Set(inOrg.map((m) => nameKey(m.displayName)));
    const members = people
      .filter((p) => {
        const id = idByName.get(p.name);
        return id ? ids.has(id) && byId.has(id) : names.has(nameKey(p.name));
      })
      .map((p) => p.name);
    out.push({
      key: `org:${lead.id}`,
      kind: "org",
      name: fill`${lead.displayName}'s {guild}`,
      members,
      stage: orgStages[lead.id] ?? "",
      badge: orgBadges[lead.id] ?? DEFAULT_ORG_BADGE,
      lead: lead.displayName,
      orgSize: inOrg.length,
    });
  }
  return out;
}

export function tagGuilds(people: Person[], guilds: TagGuild[]): Guild[] {
  return guilds.map((g) => ({
    key: `tag:${g.id}`,
    kind: "tag" as const,
    name: g.name,
    members: people.filter((p) => g.members.some((m) => namesMatch(m, p.name))).map((p) => p.name),
    stage: g.stage,
    badge: g.badge,
  }));
}

/** The roster seen through a guild: its members, and alliances made entirely inside it. */
export function scopeRoster(roster: Roster, guild: Guild | undefined, keepName?: string): Roster {
  if (!guild) return roster;
  const inGuild = new Set(guild.members.map(nameKey));
  if (keepName) inGuild.add(nameKey(keepName));
  const people = roster.people.filter((p) => inGuild.has(nameKey(p.name)));
  const pairingHistory = roster.pairingHistory.filter((h: Pairing) => h.names.every((n) => inGuild.has(nameKey(n))));
  return { ...roster, people, pairingHistory };
}
