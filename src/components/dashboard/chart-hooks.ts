import { createContext, useContext, useEffect } from "react";

import type { ChartIssues, ChartTable } from "@/lib/dashboard-charts";

// A ChartCard collects the table of the chart inside it, so its header can
// offer the chart's data as CSV.
export const ChartTableContext = createContext<
  ((table: ChartTable | null) => void) | null
>(null);

// Hands the chart's table to the enclosing ChartCard (if any). Keyed on the
// table's content, not its identity, so a table rebuilt every render does not
// loop. A table with no rows is not handed over: there is nothing to download.
export function useChartTable(table: ChartTable | null) {
  const register = useContext(ChartTableContext);
  const key = table && table.rows.length > 0 ? JSON.stringify(table) : "";
  useEffect(() => {
    if (!register) return;
    register(key ? (JSON.parse(key) as ChartTable) : null);
    return () => register(null);
  }, [register, key]);
}

// How many mounted charts report each line right now.
const reporting = new Map<string, number>();

// Logs a chart data problem once while any mounted chart has it, and again
// once no chart has had it and one does (a remount after an edit, a problem
// that comes back). An error (the chart cannot be drawn) goes to
// console.error, which console-capture forwards to the dev server's
// .browser-errors.log, so the next pre-deploy gate run fails on it. A warning
// (the chart is drawn, the data looks off) goes to console.warn, which reaches
// the preview console but not that log: data such as an unsorted feed must not
// fail a deploy.
// Each line keeps its severity whatever its text holds (a newline included).
export function useReportChartIssues(component: string, issues: ChartIssues) {
  const key = JSON.stringify([
    ...issues.errors.map((e) => ["error", `${component}: ${e}`]),
    ...issues.warnings.map((w) => ["warn", `${component} (warning): ${w}`]),
  ]);
  useEffect(() => {
    const lines = JSON.parse(key) as [string, string][];
    const tags = lines.map(([level, line]) => `${level}:${line}`);
    lines.forEach(([level, line], i) => {
      const n = reporting.get(tags[i]) ?? 0;
      reporting.set(tags[i], n + 1);
      if (n > 0) return;
      if (level === "error") console.error(line);
      else console.warn(line);
    });
    // Released a task later, so StrictMode's cleanup and remount within one
    // commit count as one mount and log once.
    return () => {
      setTimeout(() => {
        for (const tag of tags) {
          const n = reporting.get(tag) ?? 0;
          if (n > 1) reporting.set(tag, n - 1);
          else reporting.delete(tag);
        }
      }, 0);
    };
  }, [key]);
}
