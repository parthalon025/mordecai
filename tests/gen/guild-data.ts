// Guilds without the hooks: the list over a roster (org Guilds then tag Guilds), when it is still loading,
// the party/guild wording, the stage in view, and every Guild write with its badge photo files (in-memory drive).
import { createMemoryDrive, setDriveAdapter } from "@/lib/drive";
import { guildList, guildsStatus, scopeTerms, scopeStage, guildWrites } from "@/lib/guild-data";
import type { Lookup } from "@/lib/directory-team";
import { fetchGuilds, type Guild, type GuildsData } from "@/lib/guilds";
import { BADGE_FOLDER } from "@/lib/badge-image";
import { useFun } from "@/lib/fun";
import type { DirectoryPerson, OrgTree } from "@/lib/directory";
import type { Person } from "@/lib/roster";
import type { TeamSettings } from "@/lib/insights-store";
import { runOnSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";
import { skinById } from "./lib/skin";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const done = <T>(data: T): Lookup<T> => ({ data, isPending: false, isSuccess: true, error: null });
const waiting = <T>(): Lookup<T> => ({ data: undefined, isPending: true, isSuccess: false, error: null });
const failed = <T>(message: string): Lookup<T> => ({ data: undefined, isPending: false, isSuccess: false, error: new Error(message) });
const crawler = (name: string) => ({ name, themes: [], dominant: [] }) as unknown as Person;
const dp = (id: string, displayName: string): DirectoryPerson => ({ id, displayName, givenName: "", mail: "", jobTitle: "", department: "", office: "" });

const people = [crawler("Ama Mensah"), crawler("Bo Li"), crawler("Zoë Nguyễn")];
const ama = dp("ama", "Ama Mensah");
const org: OrgTree = { members: [{ ...ama, managerId: "me", depth: 1, leadId: "ama" }, { ...dp("bo-id", "Bo Li"), managerId: "ama", depth: 2, leadId: "ama" }], truncated: false };
const file: GuildsData = { guilds: [{ id: "g1", name: "Night Shift", members: ["zoë nguyễn"], stage: "storming", badge: "icon:flag", createdOn: "2026-10-01" }], orgStages: { ama: "norming" }, orgBadges: {} };

/* ---------- The list ---------- */
{
  const reportsOnly = guildList({ people, reach: "reports", file, org: org, reports: [ama], ids: new Map() });
  ok(reportsOnly.map((g) => g.key).join() === "tag:g1", "reach is your reports: tag Guilds only, even with the org loaded");
  ok(reportsOnly[0]?.members.join() === "Zoë Nguyễn", "tag Guild members are roster names");
  const wide = guildList({ people, reach: "org", file, org, reports: [ama], ids: new Map([["Bo Li", "bo-id"]]) });
  ok(wide.map((g) => g.key).join() === "org:ama,tag:g1", "Whole organization: org Guilds first, then tag Guilds");
  ok(wide[0]?.members.join() === "Ama Mensah,Bo Li" && wide[0]?.stage === "norming", `org Guild: members by directory id or name, stage from the file: ${JSON.stringify(wide[0])}`);
  ok(guildList({ people, reach: "org", file, org: undefined, reports: [ama], ids: new Map() }).map((g) => g.key).join() === "tag:g1", "org tree not loaded: tag Guilds meanwhile");
  ok(guildList({ people: [], reach: "org", file: undefined, org: undefined, reports: undefined, ids: new Map() }).length === 0, "nothing loaded, empty Party: no Guilds");
}

/* ---------- Loading and errors ---------- */
{
  const s = guildsStatus({ reach: "reports", file: done(file), org: waiting(), reports: waiting() });
  ok(!s.isPending && s.error === null && s.tagFile.length === 1 && !s.orgTruncated, "reports reach: the org lookups never hold the list");
  ok(guildsStatus({ reach: "org", file: done(file), org: waiting(), reports: done([ama]) }).isPending, "Whole organization: waits for the org tree");
  ok(guildsStatus({ reach: "reports", file: waiting<GuildsData>(), org: waiting(), reports: waiting() }).isPending, "waits for the Guilds file");
  ok(guildsStatus({ reach: "org", file: done(file), org: done({ ...org, truncated: true }), reports: done([ama]) }).orgTruncated, "org walk hit its limit: flagged");
  ok(guildsStatus({ reach: "reports", file: failed<GuildsData>("file"), org: failed<OrgTree>("org"), reports: waiting() }).error?.message === "file", "the file's error first");
  ok(guildsStatus({ reach: "reports", file: done(file), org: failed<OrgTree>("org"), reports: waiting() }).error?.message === "org", "then the org tree's");
  ok(guildsStatus({ reach: "reports", file: waiting<GuildsData>(), org: waiting(), reports: waiting() }).tagFile.length === 0, "no file yet: no tag Guilds");
}

/* ---------- Wording and stage in view ---------- */
{
  const guild = { key: "tag:g1", kind: "tag", name: "Night Shift", members: [], stage: "storming", badge: "" } as Guild;
  ok(JSON.stringify(scopeTerms(undefined)) === JSON.stringify({ party: "party", Party: "Party", inGuild: false }), "whole Party: Party wording");
  ok(JSON.stringify(scopeTerms(guild)) === JSON.stringify({ party: "guild", Party: "Guild", inGuild: true }), "a Guild open: Guild wording");
  const settings = done({ stage: "performing" } as TeamSettings);
  ok(JSON.stringify(scopeStage(undefined, settings)) === JSON.stringify({ stage: "performing", label: "Party stage", loaded: true }), "whole Party: the Party's stage");
  ok(JSON.stringify(scopeStage(guild, waiting())) === JSON.stringify({ stage: "storming", label: "Guild stage", loaded: true }), "a Guild: its own stage, loaded at once");
  ok(JSON.stringify(scopeStage(undefined, waiting())) === JSON.stringify({ stage: "", label: "Party stage", loaded: false }), "settings loading: no stage yet");
  // On Plain, the same wording in Plain's words.
  runOnSkin(PLAIN);
  ok(JSON.stringify(scopeTerms(undefined)) === JSON.stringify({ party: "org", Party: "Org", inGuild: false }), "Plain: whole org wording");
  ok(JSON.stringify(scopeTerms(guild)) === JSON.stringify({ party: "group", Party: "Group", inGuild: true }), "Plain: a group open");
  ok(scopeStage(undefined, settings).label === "Org stage" && scopeStage(guild, waiting()).label === "Group stage", "Plain: stage labels");
  runOnSkin(skinById("dungeon"));
}

/* ---------- Writes and badge photos ---------- */
const PHOTO = "img:data:image/png;base64,iVBORw0KGgo=";
const photos = (d: ReturnType<typeof createMemoryDrive>) => [...d.files.keys()].filter((p) => p.startsWith(`${BADGE_FOLDER}/`));
{
  useFun.setState({ enabled: true, seen: [], banners: [] });
  const d = createMemoryDrive();
  setDriveAdapter(d);
  const id = await guildWrites.create({ name: "Night Shift", members: ["Ola"], today: "2026-10-28", badge: PHOTO });
  let g = (await fetchGuilds()).guilds[0]!;
  ok(g.id === id && /^file:[a-z0-9]+$/.test(g.badge) && photos(d).length === 1, `a picked photo is saved as its own file, the Guild keeps a reference: ${g.badge}`);
  ok(useFun.getState().seen.includes("first-guild"), "first Guild earns its achievement");
  const firstPhoto = g.badge;

  await guildWrites.update({ id, patch: { name: "Day Shift" }, oldBadge: firstPhoto });
  g = (await fetchGuilds()).guilds[0]!;
  ok(g.name === "Day Shift" && g.badge === firstPhoto && photos(d).length === 1, "renaming keeps the badge and its photo");

  await guildWrites.update({ id, patch: { badge: PHOTO }, oldBadge: firstPhoto });
  g = (await fetchGuilds()).guilds[0]!;
  ok(g.badge !== firstPhoto && photos(d).length === 1 && photos(d)[0]!.includes(g.badge.slice(5)), "a new photo replaces the old one's file");

  await guildWrites.update({ id, patch: { badge: "icon:star" }, oldBadge: g.badge });
  ok((await fetchGuilds()).guilds[0]!.badge === "icon:star" && photos(d).length === 0, "an icon replaces the photo: its file goes");

  await guildWrites.member({ id, name: "李雷", member: true });
  ok((await fetchGuilds()).guilds[0]!.members.join() === "Ola,李雷", "a member joins");

  await guildWrites.badge({ key: `tag:${id}`, badge: PHOTO, oldBadge: "icon:star" });
  const tagPhoto = (await fetchGuilds()).guilds[0]!.badge;
  ok(tagPhoto.startsWith("file:") && photos(d).length === 1, "badge on a tag Guild: stored on the Guild");
  await guildWrites.badge({ key: "org:lead-1", badge: "icon:network" });
  ok((await fetchGuilds()).orgBadges["lead-1"] === "icon:network", "badge on an org Guild: stored by its lead");

  await guildWrites.stage({ key: `tag:${id}`, kind: "tag" }, "norming");
  await guildWrites.stage({ key: "org:lead-1", kind: "org" }, "forming");
  const f = await fetchGuilds();
  ok(f.guilds[0]!.stage === "norming" && f.orgStages["lead-1"] === "forming", "stage saved on a tag Guild or by an org Guild's lead");

  await guildWrites.remove({ id, badge: tagPhoto });
  ok((await fetchGuilds()).guilds.length === 0 && photos(d).length === 0, "removing a Guild removes its photo file");
}

console.log(`${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
