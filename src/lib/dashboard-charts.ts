import { capitalize } from "./text";
import type { Table } from "@tanstack/react-table";
import { format as formatDate, formatISO, startOfDay } from "date-fns";

import {
  formatMetric,
  maskEmails,
  percentChange,
  toCalendarDay,
  toDateValue,
  type LabelValue,
  type MetricFormat,
} from "@/lib/dashboard-data";

// Pure helpers behind the dashboard chart components: pre-draw data checks,
// one-line insights, the chart's data as a table, and CSV. No React here.

export type ChartSeriesRef = { key: string; label: string };

// A chart's data as a table, for the accessible data table and CSV export.
// Cells hold raw values; `kind` says how a cell is shown on screen.
export type ChartTableColumn = {
  label: string;
  kind: "x" | "text" | MetricFormat;
  currency?: string;
  xFormat?: string;
  dayBins?: boolean;
};
export type ChartTable = {
  columns: ChartTableColumn[];
  rows: (string | number | null)[][];
};

// Problems found before drawing. An error means the chart cannot be drawn
// honestly and is replaced by its message; a warning is drawn but logged.
export type ChartIssues = { errors: string[]; warnings: string[] };

const PERCENT_RATIO_LIMIT = 1.5;
export const MAX_DONUT_SLICES = 6;

// A finite number, or a string that is one ("12.5"); anything else is null.
export function toChartNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

// NaN, Infinity and a blank cell are gaps in the line, as Recharts draws
// them, not text.
function isTextWhereNumberBelongs(value: unknown): boolean {
  return (
    value != null &&
    !(typeof value === "string" && value.trim() === "") &&
    typeof value !== "number" &&
    toChartNumber(value) === null
  );
}

// What a non-number cell holds, for an error that must not echo the cell:
// the message reaches .browser-errors.log.
function kindOf(value: unknown): string {
  if (typeof value === "string") return "text";
  if (Array.isArray(value)) return "a list";
  if (value instanceof Date) return "a date";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}

type Lookup = { found: boolean; value: unknown };

// A path's segments: dotted names, bracketed indexes and quoted bracket keys
// ('metrics["net.revenue"]' -> metrics, net.revenue).
const PATH_SEGMENT = /\[(["'])((?:\\.|(?!\1)[^\\])*)\1\]|[^.[\]]+/g;

function pathOf(key: string): string[] {
  return Array.from(key.matchAll(PATH_SEGMENT), (m) =>
    m[1] ? m[2].replace(/\\(.)/g, "$1") : m[0],
  );
}

// A data key as Recharts reads it: the row's own property first, else a
// dotted or bracketed path ("metrics.revenue", "items[0].v", 'm["v"]').
function lookup(row: unknown, key: string): Lookup {
  if (row == null || typeof row !== "object") return { found: false, value: undefined };
  if (key in row) return { found: true, value: (row as Record<string, unknown>)[key] };
  let current: unknown = row;
  for (const part of pathOf(key)) {
    if (current == null || typeof current !== "object" || !(part in current)) {
      return { found: false, value: undefined };
    }
    current = (current as Record<string, unknown>)[part];
  }
  return { found: true, value: current };
}

export function valueAt(row: unknown, key: string): unknown {
  return lookup(row, key).value;
}

function hasKey(data: Record<string, unknown>[], key: string): boolean {
  return data.some((row) => lookup(row, key).found);
}

// Diagnostics are structural: they name the authored x key, a series by its
// place in `series`, a row by number, never a row's own keys, a label or a
// cell (a pivoted row's keys are customer content, and errors reach
// .browser-errors.log).
function percentWarning(
  what: string,
  values: (number | null)[],
  format: MetricFormat,
): string | null {
  if (format !== "percent") return null;
  const big = values.findIndex(
    (v) => v !== null && Math.abs(v) > PERCENT_RATIO_LIMIT,
  );
  return big < 0
    ? null
    : `format "percent" takes a ratio (0.12 shows as 12%), but ${what} is outside ±${PERCENT_RATIO_LIMIT} at row ${big + 1}; if the values are already percents (45 for 45%), divide by 100`;
}

// The instant a dated x stands for, null for anything else. A plain number is
// a label, as formatXValue shows it (an hour-of-day axis wraps: 22, 23, 0, 1),
// unless `dayBins` says it is an epoch day. A month ("2026-03") is dated for
// ordering, though it is shown as written.
function xSortKey(value: unknown, dayBins = false): number | null {
  if (
    dayBins &&
    (value instanceof Date ||
      typeof value === "string" ||
      typeof value === "number")
  ) {
    return toCalendarDay(value)?.getTime() ?? null;
  }
  if (
    value instanceof Date ||
    (typeof value === "string" && /^\d{4}-\d{2}(?:-\d{2}|$)/.test(value))
  ) {
    return toDateValue(value as Date | string)?.getTime() ?? null;
  }
  return null;
}

// A number, or a number held as text, that is not a date: its order on the
// axis says nothing about which period is first or latest.
function isNumericLabel(value: unknown, dayBins: boolean): boolean {
  return (
    xSortKey(value, dayBins) === null &&
    (typeof value === "number" || typeof value === "string") &&
    toChartNumber(value) !== null
  );
}

function isMissingX(value: unknown): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

// The period an x value names: its instant when dated (with `dayBins`, its
// calendar day), otherwise its text.
function periodKey(value: unknown, dayBins: boolean): string {
  const instant = xSortKey(value, dayBins);
  return instant !== null ? `t${instant}` : `s${String(value)}`;
}

function repeatsPeriod(xs: unknown[], dayBins: boolean): boolean {
  const keys = xs.filter((x) => !isMissingX(x)).map((x) => periodKey(x, dayBins));
  return new Set(keys).size < keys.length;
}

// True when a later dated x comes before an earlier one; undated x values
// (a gap, a label) are skipped, so one missing date does not hide the rest.
function outOfTimeOrder(keys: (number | null)[]): boolean {
  let previous: number | null = null;
  for (const k of keys) {
    if (k === null) continue;
    if (previous !== null && k < previous) return true;
    previous = k;
  }
  return false;
}

// Whether any row holds a number the chart can plot under `key`.
function hasNumbers(data: Record<string, unknown>[], key: string): boolean {
  return data.some((row) => toChartNumber(valueAt(row, key)) !== null);
}

// The series with a number to draw, in order; all of them when none has one
// (or there are no rows), which checkTrendData reports as an error instead.
export function seriesInData<S extends ChartSeriesRef>(
  data: Record<string, unknown>[],
  series: S[],
): S[] {
  const present = series.filter((s) => hasNumbers(data, s.key));
  return present.length > 0 ? present : series;
}

export function checkTrendData(
  data: Record<string, unknown>[],
  xKey: string,
  series: ChartSeriesRef[],
  format: MetricFormat = "number",
  dayBins = false,
): ChartIssues {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (data.length === 0) return { errors, warnings };

  if (!hasKey(data, xKey)) {
    errors.push(`x key "${xKey}" is not in any row`);
  }
  // A filter can leave a series with no rows (no P1 tickets this week), or
  // with only blanks; that is a warning while another series still draws (it
  // is left out, as seriesInData does), an error when none does.
  const drawable = series.some((s) => hasNumbers(data, s.key));
  series.forEach((s, i) => {
    const which = `series ${i + 1}`;
    const values = data.map((row) => valueAt(row, s.key));
    const text = values.findIndex(isTextWhereNumberBelongs);
    if (hasKey(data, s.key) && text >= 0) {
      errors.push(
        `${which} has text where numbers belong (row ${text + 1} holds ${kindOf(values[text])})`,
      );
      return;
    }
    if (!hasNumbers(data, s.key)) {
      const message = hasKey(data, s.key)
        ? `${which} has no numbers to draw`
        : `the key of ${which} is not in any row`;
      if (drawable) warnings.push(`${message}; it is not drawn`);
      else errors.push(message);
      return;
    }
    const warning = percentWarning(which, values.map(toChartNumber), format);
    if (warning) warnings.push(warning);
  });
  if (errors.length > 0) return { errors, warnings };

  // Keyed on the instant when x is a date, so two timestamps a few
  // milliseconds apart are two periods even though they print alike.
  const seen = new Map<string, { row: number; n: number }>();
  data.forEach((row, i) => {
    const key = periodKey(valueAt(row, xKey), dayBins);
    const entry = seen.get(key);
    if (entry) entry.n += 1;
    else seen.set(key, { row: i + 1, n: 1 });
  });
  const repeated = Array.from(seen.values()).find((e) => e.n > 1);
  if (repeated) {
    warnings.push(
      `the x value of row ${repeated.row} appears ${repeated.n} times; aggregate to one row per period first (bucketByTime)`,
    );
  }
  if (outOfTimeOrder(data.map((row) => xSortKey(valueAt(row, xKey), dayBins)))) {
    warnings.push("x values are not in time order; sort the rows oldest first");
  }
  return { errors, warnings };
}

export function checkCategoryData(
  data: LabelValue[],
  chart: "bar" | "share",
  format: MetricFormat = "number",
): ChartIssues {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows = data as unknown as Record<string, unknown>[];
  for (const key of ["label", "value"]) {
    if (data.length > 0 && !hasKey(rows, key)) errors.push(`the ${key} key is not in any row`);
  }
  if (errors.length > 0) return { errors, warnings };
  const text = data.findIndex((d) => isTextWhereNumberBelongs(d.value));
  if (text >= 0) {
    errors.push(
      `category ${text + 1} has text where a number belongs (it holds ${kindOf(data[text].value)})`,
    );
    return { errors, warnings };
  }
  const values = data.map((d) => toChartNumber(d.value));
  const percent = percentWarning("a value", values, format);
  if (percent) warnings.push(percent);

  const counts = new Map<string, { row: number; n: number }>();
  data.forEach((d, i) => {
    // String(): a label can be a number at runtime, and 1 and "1" draw as one category.
    const label = String(d.label);
    const entry = counts.get(label);
    if (entry) entry.n += 1;
    else counts.set(label, { row: i + 1, n: 1 });
  });
  const repeated = Array.from(counts.values()).find((e) => e.n > 1);
  if (repeated) {
    warnings.push(
      `the label of category ${repeated.row} appears ${repeated.n} times; aggregate first (groupSum)`,
    );
  }
  if (chart === "share") {
    const negative = values.filter((v) => v !== null && v < 0).length;
    if (negative > 0) {
      warnings.push(
        `a donut cannot show negative values; ${negative} dropped (use BarBreakdown)`,
      );
    }
    const positive = values.filter((v) => v !== null && v > 0).length;
    if (positive > MAX_DONUT_SLICES) {
      warnings.push(
        `${positive} slices is too many for a donut; ${positive - MAX_DONUT_SLICES + 1} folded into "Other" (use BarBreakdown to rank them)`,
      );
    }
  }
  return { errors, warnings };
}

// The year of an x value, read the way `formatXValue` reads it.
function xYear(value: unknown, dayBins = false): number | null {
  if (
    dayBins &&
    (value instanceof Date ||
      typeof value === "string" ||
      typeof value === "number")
  ) {
    return toCalendarDay(value)?.getFullYear() ?? null;
  }
  if (
    value instanceof Date ||
    (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
  ) {
    return toDateValue(value)?.getFullYear() ?? null;
  }
  return null;
}

// x values that look like dates (Date, "2026-03-01…") are formatted with
// `pattern`; anything else is shown as text. With `dayBins` (a calendar-binned
// column: `bin(…, 1d)`, `bin(…, 7d)`, `startofday`/`startofweek`/`startofmonth`)
// every form `inRange` and `bucketByTime` read, epoch numbers included, is a
// date, and a UTC-midnight value is shown as its calendar day (`toCalendarDay`);
// without it every value is an instant in local time, as an hourly row is.
export function formatXValue(
  value: unknown,
  pattern = "MMM d, yyyy",
  dayBins = false,
): string {
  if (
    dayBins &&
    (value instanceof Date ||
      typeof value === "string" ||
      typeof value === "number")
  ) {
    const date = toCalendarDay(value);
    if (date) return formatDate(date, pattern);
  } else if (
    value instanceof Date ||
    (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
  ) {
    const date = toDateValue(value);
    if (date) return formatDate(date, pattern);
  }
  return value == null ? "" : String(value);
}

// Two values tie when they show alike (10.1 + 20.2 against 30.3 both show as
// 30.3); $1.006 and $1.004 show as $1.01 and $1.00, so they do not, even
// though their gap shows as $0.00.
function shownEqual(a: number, b: number, fmt: (v: number) => string): boolean {
  return fmt(a) === fmt(b);
}

// The gap between two values. Between two percents it is in percentage
// points: 50% against 30% is 20 points ahead, not 20% (that would be 66.7%).
// A gap too small to show is "just ahead", never "$0.00 ahead".
function gapText(gap: number, format: MetricFormat, fmt: (v: number) => string): string {
  if (fmt(gap) === fmt(0)) return "just";
  if (format !== "percent") return fmt(gap);
  const points = fmt(gap).replace("%", "").trim();
  return `${points} percentage ${points === "1" ? "point" : "points"}`;
}

// Facts a reader would otherwise work out from the plot: the change over the
// period and the peak of the first series, and which series leads at the
// latest period (with its gap to the next) when there are several.
export function trendInsights(
  data: Record<string, unknown>[],
  xKey: string,
  series: ChartSeriesRef[],
  format: MetricFormat = "number",
  currency?: string,
  xFormat = "MMM d",
  dayBins = false,
): string[] {
  if (data.length < 2 || series.length === 0) return [];
  const xs = data.map((row) => valueAt(row, xKey));
  // "From the first to the latest period" means nothing over unsorted rows,
  // or over plain numbers whose order is not a time order (22, 23, 0 hours;
  // 2025, 2024, 2023 years).
  if (outOfTimeOrder(xs.map((x) => xSortKey(x, dayBins)))) return [];
  if (xs.some((x) => isNumericLabel(x, dayBins))) return [];
  // Two rows for one period make "first", "latest" and "peak" depend on row
  // order (10 then 20 on Jan 1 "rose 100% from Jan 1 to Jan 1"); checkTrendData
  // warns, and the chart states nothing it cannot back.
  if (repeatsPeriod(xs, dayBins)) return [];
  // A row with no x is no period: it is neither an endpoint nor the latest.
  const dated = data
    .map((row, i) => ({ row, i }))
    .filter(({ i }) => !isMissingX(xs[i]));
  if (dated.length < 2) return [];
  const latestIndex = dated[dated.length - 1].i;
  const out: string[] = [];
  const fmt = (v: number) => formatMetric(v, format, currency);

  const primary = series[0];
  const points = dated
    .map(({ row, i }) => ({
      x: xs[i],
      v: toChartNumber(valueAt(row, primary.key)),
      i,
    }))
    .filter((p): p is { x: unknown; v: number; i: number } => p.v !== null);
  if (points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    // "Dec 1 to Feb 1" hides that a year turned; name the years then.
    const firstYear = xYear(first.x, dayBins);
    const lastYear = xYear(last.x, dayBins);
    const xPattern =
      !/y/.test(xFormat) && firstYear !== null && lastYear !== null && firstYear !== lastYear
        ? `${xFormat}, yyyy`
        : xFormat;
    // A rate's change is in percentage points (10% to 15% rose 5 points, not
    // 50%), as gapText states a gap.
    const change =
      format === "percent" ? last.v - first.v : percentChange(last.v, first.v);
    const span = `from ${formatXValue(first.x, xPattern, dayBins)} to ${formatXValue(last.x, xPattern, dayBins)}`;
    const parts: string[] = [];
    const size =
      change === null
        ? null
        : format === "percent"
          ? gapText(Math.abs(change), format, fmt)
          : formatMetric(Math.abs(change), "percent");
    if (change === 0) parts.push(`${primary.label} was flat ${span}`);
    // A change too small to show ("rose 0%") is said as such.
    else if (size === formatMetric(0, "percent") || size === "just") {
      parts.push(`${primary.label} was nearly flat ${span}`);
    } else if (change !== null) {
      parts.push(`${primary.label} ${change > 0 ? "rose" : "fell"} ${size} ${span}`);
    }
    const peak = points.reduce((best, p) => (p.v > best.v ? p : best));
    if (peak !== first) {
      parts.push(
        peak.i === latestIndex
          ? `peak ${fmt(peak.v)} at the latest period`
          : `peak ${fmt(peak.v)} on ${formatXValue(peak.x, xPattern, dayBins)}`,
      );
    }
    if (parts.length > 0) {
      const sentence = parts.join("; ");
      out.push(capitalize(sentence) + ".");
    }
  }

  if (series.length > 1) {
    const latest = data[latestIndex];
    const ranked = series
      .map((s) => ({ label: s.label, v: toChartNumber(valueAt(latest, s.key)) }))
      .filter((r): r is { label: string; v: number } => r.v !== null)
      .sort((a, b) => b.v - a.v);
    if (ranked.length >= 2 && !shownEqual(ranked[0].v, ranked[1].v, fmt)) {
      out.push(
        `${ranked[0].label} leads at the latest period (${fmt(ranked[0].v)}), ${gapText(ranked[0].v - ranked[1].v, format, fmt)} ahead of ${ranked[1].label}.`,
      );
    }
  }
  return out;
}

// The leader, its share of the total when the measure adds up, and its gap
// to the runner-up.
export function categoryInsights(
  data: LabelValue[],
  format: MetricFormat = "number",
  currency?: string,
  additive = format !== "percent",
): string[] {
  const items = data
    .map((d) => ({ label: d.label, v: toChartNumber(d.value) }))
    .filter((d): d is { label: string; v: number } => d.v !== null)
    // String(): an hour-of-day breakdown can carry numeric labels at runtime.
    .sort((a, b) => b.v - a.v || String(a.label).localeCompare(String(b.label)));
  if (items.length < 2) return [];
  const fmt = (v: number) => formatMetric(v, format, currency);
  const [top, second] = items;
  const total = items.reduce((sum, d) => sum + d.v, 0);
  const share =
    additive && total > 0 && items.every((d) => d.v >= 0)
      ? ` (${formatMetric(top.v / total, "percent")} of the total)`
      : "";
  if (shownEqual(top.v, second.v, fmt)) {
    const tied = items.filter((d) => shownEqual(top.v, d.v, fmt)).map((d) => d.label);
    const names = `${tied.slice(0, -1).join(", ")} and ${tied[tied.length - 1]}`;
    return [`${names} are tied at ${fmt(top.v)}${share}.`];
  }
  return [
    `${top.label} is highest at ${fmt(top.v)}${share}, ${gapText(top.v - second.v, format, fmt)} ahead of ${second.label}.`,
  ];
}

// A Date as local ISO time with its offset ("2026-03-01T00:00:00+01:00"), so
// the time the chart shows stays the time in the file, and its milliseconds
// when it has any; an invalid Date is an empty cell, not a throw.
function dateCell(value: Date): string | null {
  if (Number.isNaN(value.getTime())) return null;
  return value.getMilliseconds()
    ? formatDate(value, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX")
    : formatISO(value);
}

// A day bin (with `dayBins`, a Date or epoch-millisecond number at UTC or
// local midnight, or an Excel serial) is written as the calendar day the chart
// and table show, not as a local instant on the day before for viewers west of
// UTC, nor a bare number. Any other Date or number the chart reads as a date is
// its instant; a Date and its epoch number are written alike.
function rawX(value: unknown, dayBins = false): string | number | null {
  if (dayBins && (value instanceof Date || typeof value === "number")) {
    const date = toCalendarDay(value);
    if (date) {
      const midnight = date.getTime() === startOfDay(date).getTime();
      return midnight ? formatDate(date, "yyyy-MM-dd") : dateCell(date);
    }
  }
  if (value instanceof Date) return dateCell(value);
  if (typeof value === "number" || typeof value === "string") return value;
  return value == null ? null : String(value);
}

// One row per x value, one column per series.
export function trendTable(
  data: Record<string, unknown>[],
  xKey: string,
  series: ChartSeriesRef[],
  format: MetricFormat = "number",
  currency?: string,
  xFormat = "MMM d, yyyy",
  dayBins = false,
): ChartTable {
  return {
    columns: [
      { label: "Period", kind: "x", xFormat, dayBins },
      ...series.map((s) => ({ label: s.label, kind: format, currency })),
    ],
    rows: data.map((row) => [
      rawX(valueAt(row, xKey), dayBins),
      ...series.map((s) => toChartNumber(valueAt(row, s.key))),
    ]),
  };
}

// Every category, largest first (or in the given order), with its share of
// the total when the measure adds up.
export function categoryTable(
  data: LabelValue[],
  format: MetricFormat = "number",
  currency?: string,
  { withShare = format !== "percent", ordered = false } = {},
): ChartTable {
  const items = ordered
    ? data
    : [...data].sort(
        (a, b) =>
          (toChartNumber(b.value) ?? -Infinity) -
            (toChartNumber(a.value) ?? -Infinity) ||
          String(a.label).localeCompare(String(b.label)),
      );
  const total = items.reduce(
    (sum, d) => sum + Math.max(0, toChartNumber(d.value) ?? 0),
    0,
  );
  const share =
    withShare &&
    total > 0 &&
    items.every((d) => (toChartNumber(d.value) ?? 0) >= 0);
  return {
    columns: [
      { label: "Category", kind: "text" },
      { label: "Value", kind: format, currency },
      ...(share ? [{ label: "Share", kind: "percent" as const }] : []),
    ],
    rows: items.map((d) => {
      const v = toChartNumber(d.value);
      return share
        ? [d.label, v, v !== null && v >= 0 ? v / total : null]
        : [d.label, v];
    }),
  };
}

export function formatTableCell(
  value: string | number | null,
  column: ChartTableColumn,
): string {
  if (column.kind === "x") return formatXValue(
      value,
      column.xFormat ?? "MMM d, yyyy",
      column.dayBins,
    );
  if (column.kind === "text") return value == null ? "" : String(value);
  return formatMetric(toChartNumber(value), column.kind, column.currency);
}

// A spreadsheet opening the file would run a cell starting with one of these
// as a formula, some importers after trimming leading whitespace; prefix it
// with a quote so it stays text.
const FORMULA_START = /^\s*[=+\-@\t\r]/;

// A number held as text ("-5") stays a number in the spreadsheet.
function defuseFormula(text: string): string {
  return FORMULA_START.test(text) && toChartNumber(text) === null
    ? `'${text}`
    : text;
}

function csvCell(value: string | number | null): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  // Excel in a semicolon-separator locale splits a cell on ";" even inside
  // quotes, so every piece after one is defused as a cell of its own.
  const text = String(value).split(";").map(defuseFormula).join(";");
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Raw values, so the numbers stay numbers in a spreadsheet.
export function tableToCsv(table: ChartTable): string {
  const lines = [
    table.columns.map((c) => csvCell(c.label)).join(","),
    ...table.rows.map((row) => row.map(csvCell).join(",")),
  ];
  return lines.join("\r\n") + "\r\n";
}

// "Sales by region" -> "sales-by-region"; "Ventes été" -> "ventes-ete";
// other scripts keep their letters and marks ("データ", "बिक्री").
export function exportFileName(title: string, extension: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+/, "");
  const slug = Array.from(words).slice(0, 60).join("").replace(/-+$/, "");
  return `${slug || "chart"}.${extension}`;
}

// Strings have email addresses masked, as on screen; an object or a list is
// written as JSON rather than "[object Object]".
function plainCell(value: unknown): string | number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return dateCell(value);
  if (typeof value === "object") {
    try {
      return maskEmails(JSON.stringify(value));
    } catch {
      return maskEmails(String(value));
    }
  }
  return maskEmails(String(value));
}

// A DashboardTable's data as TanStack resolves it, from the table's leaf
// columns and its rows before pagination (every page, in the shown sort
// order): every column with an accessor (an `accessorKey`, dotted or not, an
// `accessorFn`, the leaves of a grouped column). A display column (no
// accessor) is left out; a column whose header is not a string is labelled
// with its id.
export function tableExport<T>(table: Table<T>): ChartTable | null {
  const columns = table.getAllLeafColumns().filter((c) => c.accessorFn);
  const rows = table.getPrePaginationRowModel().rows;
  if (columns.length === 0 || rows.length === 0) return null;
  return {
    columns: columns.map((c) => ({
      label: typeof c.columnDef.header === "string" ? c.columnDef.header : c.id,
      kind: "text" as const,
    })),
    rows: rows.map((row) => columns.map((c) => plainCell(row.getValue(c.id)))),
  };
}