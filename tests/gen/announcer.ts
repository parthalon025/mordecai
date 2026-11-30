import { ALL_LINES, announceBox, claimLine, tossLine, undoLine, alreadyAlliesLine, emptyLine, checkLine, whoOf } from "@/lib/loot-announcer";
import { rarityOf, LOOT_KINDS, type LootBox, type LootKind } from "@/lib/loot";
let fails = 0, checks = 0;
const seen = new Set<string>();
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; const k = what.slice(0, 60); if (!seen.has(k)) { seen.add(k); console.log("✗", what); } } };
const TEAMWORD = /\b(team|teammates?|team's)\b|\bTeam(?!s\b)/i;
const bad = /undefined|NaN|null|\[object|\{item\}|\{who\}|\{boxes\}|\s{2,}| ,| \.(?!\.)|\.\.(?!\.)|“”|"\s*"/;
const TITLES = ["Ask where they want more scope", "Run the partner kickoff!", "A title with “quotes” already.", "Short", "x".repeat(90)];
const ABOUTS = [[], ["Zoë Nguyễn"], ["李 华"], ["Ola", "José García"], ["Ama Mensah", "D'Angelo Reyes", "Ng"]];
const days = Array.from({ length: 60 }, (_, i) => `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`);
const variety = new Map<string, Set<string>>();
let n = 0;
for (const k of LOOT_KINDS.map((x) => x.id as LootKind))
  for (const about of ABOUTS) {
    if (k === "alliance" && about.length !== 2) continue;
    for (const title of TITLES)
      for (let i = 0; i < 40; i++) {
        const box: LootBox = { id: `b-${n++}`, created: "", about, kind: k, title, text: "t", themes: [], principle: "", rarity: rarityOf(k, about) };
        for (const day of days.slice(0, 15)) {
          const a = announceBox(box, day);
          ok(!bad.test(a), `announce: ${a}`);
          ok(!TEAMWORD.test(a), `team wording: ${a}`);
          ok(a.length <= 420 + title.length, `announce length ${a.length}: ${a}`);
          ok(a === announceBox(box, day), "stable within a day");
          ok(a.includes(whoOf(about)) && a.includes("“"), `names who and item: ${a}`);
          ok(!/(^|[.!?] )the whole party/.test(a), `no sentence starts lower-case: ${a}`);
          const key = `${box.rarity}:${k}`;
          if (!variety.has(key)) variety.set(key, new Set());
          variety.get(key)!.add(a.replace(/“[^”]*”/g, "“”").replace(whoOf(about), "WHO"));
          for (const l of [claimLine(box, day), tossLine(box, day), undoLine(box, day)]) {
            ok(!bad.test(l) && !TEAMWORD.test(l), `action line: ${l}`);
          }
        }
        ok(new Set(days.map((d) => announceBox(box, d))).size >= 8, "changes across days");
      }
  }
for (const [k, v] of variety) ok(v.size >= 40, `variety for ${k}: ${v.size}`);
for (const l of [...ALL_LINES.TOSS, ...ALL_LINES.UNDO, ...ALL_LINES.ALREADY_ALLIES, ...ALL_LINES.EMPTY, ...ALL_LINES.CHECK_NONE, ...ALL_LINES.CHECK_SOME]) ok(!TEAMWORD.test(l), `team wording: ${l}`);
for (let i = 0; i < 200; i++) {
  ok(!bad.test(alreadyAlliesLine(`s${i}`)) && !bad.test(emptyLine(`s${i}`)), "misc lines");
  for (const c of [0, 1, 2, 17]) { const l = checkLine(c, `s${i}`); ok(!bad.test(l) && (c !== 1 || /1 fresh box\b/.test(l)) && (c < 2 || /fresh boxes/.test(l)), `check line ${c}: ${l}`); }
}
console.log([...variety].map(([k, v]) => `${k}=${v.size}`).join(" "));
console.log(`checks: ${checks}; failures: ${fails}`);
if (fails) process.exitCode = 1;
// A few to read
const sample = (kind: LootKind, about: string[], title: string, day: string) => announceBox({ id: `demo-${kind}-${about.length}`, created: "", about, kind, title, text: "", themes: [], principle: "", rarity: rarityOf(kind, about) }, day);
console.log("\n" + [
  sample("insight", ["Priya Shah"], "Thrives on a fresh audience", "2026-10-27"),
  sample("duel", ["Marcus Lee"], "Ask who they'd like to win over next", "2026-10-27"),
  sample("quest", ["Elena Ruiz"], "Run the partner kickoff", "2026-10-27"),
  sample("alliance", ["Priya Shah", "Marcus Lee"], "Priya and Marcus on onboarding", "2026-10-27"),
  sample("insight", [], "The party leans on relationships", "2026-10-27"),
  sample("duel", ["Marcus Lee"], "Ask who they'd like to win over next", "2026-10-28"),
].join("\n\n"));
