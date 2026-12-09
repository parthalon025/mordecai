import * as XLSX from "xlsx";
import type { Bestiary, GapPlan, GapRow, DomainGap } from "@/lib/boss-engine";
import type { RawResponse, Session, TotalsRow } from "@/lib/boss-types";
import { CATEGORY_LABEL, ROLE_LABEL } from "@/lib/boss-content";
import { DOMAINS } from "@/lib/roster";
import { PRIVATE_NOTE, privateWhyHead, safeCopy } from "@/lib/boss-why";
import { labelWord, midWord, onSkin } from "@/lib/skin";
import { PLAIN } from "@/lib/skins";

// Two exports, both downloads, so both in plain words whatever the Manager's
// Skin. Share: totals, demand, gap map and plan, with no names, answers or
// Matchups. Private: everything, marked confidential; why text only when the
// manager opts in for that export (ADR 0010).

type Row = (string | number | null)[];

function sheet(wb: XLSX.WorkBook, name: string, rows: Row[]) {
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
}

export interface ShareInput {
  /** Whose totals: the whole Party, or one Guild. */
  scope: "party" | "guild";
  today: string;
  bestiary: Bestiary;
  gaps: GapRow[];
  domains: DomainGap[];
  plan: GapPlan[];
  totals: TotalsRow[];
}

export function shareWorkbook(i: ShareInput): XLSX.WorkBook {
  return onSkin(PLAIN, () => shareSheets(i));
}

function shareSheets(i: ShareInput): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const b = i.bestiary;
  sheet(wb, "Summary", [
    [`${labelWord("bossRoom", true)} summary`, labelWord(i.scope)],
    ["Date", i.today],
    ["Sessions", b.sessions],
    ["Votes", b.votes],
    ["Confidence", b.confidence],
    ["Top strengths", b.rows.slice(0, 5).map((r) => r.theme).join(", ")],
    ["Critical gaps", i.gaps.filter((g) => g.zone === "Critical gap").map((g) => g.theme).join(", ")],
    ...DOMAINS.map((d): Row => [`${d} share of demand (%)`, b.split[d]]),
    [],
    [`Totals only: no names, individual answers or ${midWord("matchup", true)}. Not for performance reviews, hiring, promotion or pay.`],
  ]);
  sheet(wb, "Demand", [["Strength", "Domain", "Weighted points", "Picked in (% of rooms)"], ...b.rows.map((r): Row => [r.theme, r.domain, Math.round(r.points * 10) / 10, Math.round(r.pickRate * 100)])]);
  sheet(wb, "Gap map", [
    ["Strength", "Domain", "Zone", "High demand", "High supply", `${labelWord("crawler", true)} with it in Top 5`, "Developed cover"],
    ...i.gaps.map((g): Row => [g.theme, g.domain, g.zone, g.highDemand ? "yes" : "no", g.highSupply ? "yes" : "no", g.supply.length, g.developed.length]),
    [],
    ["Domain", "Zone", "Share of demand (%)", `${labelWord("crawler", true)} leading with it`],
    ...i.domains.map((d): Row => [d.domain, d.zone, d.share, d.supply.length]),
  ]);
  sheet(wb, "Plan", [["Critical gap", "Domain", "Mentors (count)", "Learners (count)", `${labelWord("battle")} exercise`], ...i.plan.map((p): Row => [p.theme, p.domain, p.mentors.length, p.learners.length, p.battle])]);
  sheet(wb, "Sessions", [
    ["Room", "Category", "Role", "Date", "Voters", "Move", "Agreement (W)", "Shift", "Contested", ...DOMAINS.map((d) => `${d} (%)`)],
    ...i.totals.map((t): Row => [t.title, CATEGORY_LABEL[t.category], ROLE_LABEL[t.role], t.date, t.voters, t.move, t.agreement, t.shift, t.contested ? "yes" : "no", ...DOMAINS.map((d) => t.split[d])]),
  ]);
  return wb;
}

export interface PrivateInput {
  today: string;
  sessions: Session[];
  nameOf: (voter: string) => string | undefined;
  /** Why text read live from the vote source at export time (memory only). */
  live: Record<string, Record<string, RawResponse>>;
  /** The manager opted in to why text for this export. */
  includeWhy?: boolean;
}

export { whyExportNote } from "@/lib/boss-why";

export function privateWorkbook(i: PrivateInput, share: XLSX.WorkBook): XLSX.WorkBook {
  return onSkin(PLAIN, () => privateSheets(i, share));
}

function privateSheets(i: PrivateInput, share: XLSX.WorkBook): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const head = privateWhyHead(!!i.includeWhy);
  for (const n of share.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Row>(share.Sheets[n], { header: 1 });
    sheet(wb, n, [[head.note], ...rows]);
  }
  const who = (v: string) => i.nameOf(v) ?? v;
  const why = (s: Session) => safeCopy("private-export", s, { optIn: !!i.includeWhy, live: i.live[s.id] });
  sheet(wb, labelWord("loadout", true), [
    [head.loadoutsNote],
    ["Session date", "Room", "Window", "Move", labelWord("crawler"), "#1", "#2", "#3", ...head.columns, "Want to lead", "Most like me", "Least like me", "Guest", "Manager", "Panel"],
    ...i.sessions.flatMap((s) => {
      const saved = why(s);
      return s.loadouts.map((l): Row => {
        const win = s.windows.find((x) => x.id === l.window);
        return [s.date, s.room.title, win?.kind ?? "", win?.move ?? "", who(l.voter), ...l.picks, ...saved.cells(l.ref), l.want, l.most, l.least, l.flags.guest ? "yes" : "", l.flags.manager ? "yes" : "", l.flags.panel ? "yes" : ""];
      });
    }),
  ]);
  sheet(wb, labelWord("matchup", true), [
    [PRIVATE_NOTE],
    ["Session date", "Room", "Category", labelWord("crawler"), "Role", "Mentor", "Decided"],
    ...i.sessions.flatMap((s) => s.decisions.map((d): Row => [s.date, s.room.title, CATEGORY_LABEL[s.room.category], d.name, d.role, d.guide ?? "", d.date])),
  ]);
  sheet(wb, "Outcome log", [
    [PRIVATE_NOTE],
    ["Session date", "Room", labelWord("crawler"), "Role", "How it went", "Logged", "Note"],
    ...i.sessions.flatMap((s) => s.outcomes.map((o): Row => [s.date, s.room.title, o.name, o.role, o.result, o.date, o.note ?? ""])),
  ]);
  sheet(wb, "Reviews", [
    [PRIVATE_NOTE],
    ["Session date", "Room", "Planned", "Happened", "Why", "Sustain", "Improve"],
    ...i.sessions.filter((s) => s.room.type === "raid").map((s): Row => [s.date, s.room.title, s.review.planned, s.review.happened, s.review.why, s.review.sustain, s.review.improve]),
  ]);
  return wb;
}

export function downloadWorkbook(wb: XLSX.WorkBook, fileName: string) {
  const data = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}

/** The Share workbook's file name, in plain words whatever Skin the Manager is on: "Work scenarios summary 2026-10-29.xlsx". */
export const shareFileName = (today: string): string => onSkin(PLAIN, () => `${labelWord("bossRoom", true)} summary ${today}.xlsx`);

/** The Private workbook's file name, in plain words like the workbook: "Confidential Work scenarios 2026-10-29.xlsx". */
export const privateFileName = (today: string): string => onSkin(PLAIN, () => `Confidential ${labelWord("bossRoom", true)} ${today}.xlsx`);
