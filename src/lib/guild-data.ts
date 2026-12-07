import type { TeamStage } from "@/lib/coaching";
import { deletePhoto, persistBadge } from "@/lib/badge-image";
import type { DirectoryPerson, OrgTree } from "@/lib/directory";
import type { Lookup } from "@/lib/directory-team";
import { achieve } from "@/lib/fun";
import type { GuildsValue } from "@/lib/guilds-context";
import {
  createGuild,
  deleteGuild,
  orgGuilds,
  setGuildMember,
  setOrgBadge,
  setOrgStage,
  tagGuilds,
  updateGuild,
  type Guild,
  type GuildsData,
  type TagGuild,
} from "@/lib/guilds";
import type { TeamSettings } from "@/lib/insights-store";
import type { Person } from "@/lib/roster";
import { word, fill } from "@/lib/skin";

// Guilds behind the guild hooks: the list over the roster, when it is still
// loading, the wording and stage for what is in view, and every Guild write
// with its badge photo files. Directory results come in as data; the Guilds
// file and photos go through the Drive module.

export type Reach = "reports" | "org";

/** Every Guild over the roster: org Guilds (only when reach is "org" and the org is loaded), then tag Guilds. */
export function guildList(s: {
  people: Person[];
  reach: Reach;
  file: GuildsData | undefined;
  org: OrgTree | undefined;
  reports: DirectoryPerson[] | undefined;
  /** Roster name → directory id, for people found in the directory. */
  ids: Map<string, string>;
}): Guild[] {
  const orgList =
    s.reach === "org" && s.org && s.reports
      ? orgGuilds(s.people, s.org.members, s.reports, s.file?.orgStages ?? {}, s.ids, s.file?.orgBadges ?? {})
      : [];
  return [...orgList, ...tagGuilds(s.people, s.file?.guilds ?? [])];
}

/** Loading, errors and the stored tag Guilds; the org lookups only hold the list when reach is "org". */
export function guildsStatus(s: {
  reach: Reach;
  file: Lookup<GuildsData>;
  org: Lookup<OrgTree>;
  reports: Lookup<DirectoryPerson[]>;
}): Omit<GuildsValue, "guilds"> {
  return {
    tagFile: s.file.data?.guilds ?? ([] as TagGuild[]),
    isPending: s.file.isPending || (s.reach === "org" && (s.org.isPending || s.reports.isPending)),
    error: s.file.error ?? s.org.error ?? null,
    orgTruncated: !!s.org.data?.truncated,
  };
}

/** "party" or "guild" wording (in the Skin's words), depending on whether a Guild is open. */
export function scopeTerms(guild: Guild | undefined) {
  const term = guild ? "guild" : "party";
  return { party: word(term, { lower: true }), Party: word(term), inGuild: !!guild };
}

/** The stage for what is in view: the Guild's own, or the Party's from settings. */
export function scopeStage(guild: Guild | undefined, settings: Lookup<TeamSettings>): { stage: TeamStage | ""; label: string; loaded: boolean } {
  return {
    stage: guild ? guild.stage : (settings.data?.stage ?? ""),
    label: guild ? fill("{Guild} stage") : fill("{Party} stage"),
    loaded: guild ? true : settings.isSuccess,
  };
}

async function dropPhoto(badge: string) {
  if (badge.startsWith("file:")) await deletePhoto(badge.slice(5));
}

type GuildPatch = Partial<Pick<TagGuild, "name" | "members" | "stage" | "badge">>;

/**
 * Guild writes. A picked photo ("img:") is saved as its own file first and
 * the Guild keeps a "file:" reference; a replaced or removed photo's file is
 * deleted after the Guild is saved, best effort.
 */
export const guildWrites = {
  /** Returns the new Guild's id. */
  async create(v: { name: string; members: string[]; today: string; badge?: string }): Promise<string> {
    const id = await createGuild(v.name, v.members, v.today, v.badge ? await persistBadge(v.badge) : undefined);
    achieve("first-guild");
    return id;
  },
  async update(v: { id: string; patch: GuildPatch; oldBadge?: string }) {
    const badge = v.patch.badge !== undefined ? await persistBadge(v.patch.badge) : undefined;
    await updateGuild(v.id, badge !== undefined ? { ...v.patch, badge } : v.patch);
    if (badge !== undefined && v.oldBadge && v.oldBadge !== badge) await dropPhoto(v.oldBadge);
  },
  member: (v: { id: string; name: string; member: boolean }) => setGuildMember(v.id, v.name, v.member),
  async remove(v: { id: string; badge: string }) {
    await deleteGuild(v.id);
    await dropPhoto(v.badge);
  },
  /** Badge for any Guild: tag Guilds store it on the Guild, org Guilds by lead. */
  async badge(v: { key: string; badge: string; oldBadge?: string }) {
    const badge = await persistBadge(v.badge);
    await (v.key.startsWith("org:") ? setOrgBadge(v.key.slice(4), badge) : updateGuild(v.key.slice(4), { badge }));
    if (v.oldBadge && v.oldBadge !== badge) await dropPhoto(v.oldBadge);
  },
  /** A Guild's stage: on the Guild for tag Guilds, by lead for org Guilds. */
  stage(guild: Pick<Guild, "key" | "kind">, stage: TeamStage | ""): Promise<void> {
    const id = guild.key.slice(4);
    return guild.kind === "org" ? setOrgStage(id, stage) : updateGuild(id, { stage });
  },
};
