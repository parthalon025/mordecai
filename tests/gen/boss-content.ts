// Starter packs: every room passes the authoring standard.
// Runs under every Skin.
import { STARTER_ROOMS, ROLE_LABEL, CATEGORY_LABEL, PRESSURE_LABEL } from "@/lib/boss-content";
import { checkRoom, packPressures, wordCount } from "@/lib/boss-engine";
import { DOMAINS } from "@/lib/roster";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const TEAMWORD = /\b(team|teams|teammates?|team's)\b/i;
const roles = Object.keys(ROLE_LABEL);
ok(roles.length === 7, "seven roles");
const keys = new Set<string>();
for (const role of roles) {
  const pack = STARTER_ROOMS.filter((r) => r.role === role);
  ok(pack.length >= 10 && pack.length <= 12, `${role}: 10-12 rooms (${pack.length})`);
  ok(packPressures(pack).missing.length === 0, `${role}: covers all 8 pressures (missing ${packPressures(pack).missing.join(", ")})`);
  ok(new Set(pack.map((r) => r.category)).size >= 5, `${role}: at least 5 categories`);
}
for (const r of STARTER_ROOMS) {
  const where = `${r.key}`;
  ok(!keys.has(r.key), `${where}: unique key`);
  keys.add(r.key);
  ok(/^starter:[a-z-]+:[a-z0-9-]+$/.test(r.key), `${where}: key format`);
  ok(r.source === "starter" && r.type === "single" && r.referenceType === "none" || r.type === "raid", `${where}: starter defaults`);
  ok(r.category in CATEGORY_LABEL, `${where}: category`);
  ok(r.pressures.length >= 1 && r.pressures.length <= 3 && r.pressures.every((p) => p in PRESSURE_LABEL), `${where}: pressures`);
  const f = checkRoom(r, []);
  ok(f.filter((x) => x.level === "must fix").length === 0, `${where}: must-fix findings ${JSON.stringify(f.filter((x) => x.level === "must fix"))}`);
  ok(f.filter((x) => x.level === "check").length === 0, `${where}: common-word theme names ${JSON.stringify(f.filter((x) => x.level === "check"))}`);
  ok(r.approaches.length === 4 && r.approaches.map((a) => a.id).join("") === "ABCD", `${where}: approaches A-D`);
  ok(new Set(r.approaches.map((a) => a.domain)).size === 4 && r.approaches.every((a) => DOMAINS.includes(a.domain)), `${where}: one approach per domain`);
  const all = [r.title, r.happening, r.involved, r.stakes, r.success, r.constraints, ...r.approaches.map((a) => a.text)].join(" ");
  ok(!TEAMWORD.test(all), `${where}: never says team`);
  ok([r.involved, r.stakes, r.success, r.constraints].every((x) => x.trim().length > 10), `${where}: template fields filled`);
  ok(wordCount(r.happening) >= 60 && wordCount(r.happening) <= 120, `${where}: 60-120 words`);
}
// Which letter holds which domain varies across rooms, so letters don't teach a pattern.
const firstDomains = new Set(STARTER_ROOMS.map((r) => r.approaches[0].domain));
ok(firstDomains.size === 4, "approach A's domain varies");
console.log(`${STARTER_ROOMS.length} rooms, ${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
