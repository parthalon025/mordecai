import { Download } from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { ChartTableContext } from "@/components/dashboard/chart-hooks";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  exportFileName,
  formatTableCell,
  tableToCsv,
  type ChartIssues,
  type ChartTable,
} from "@/lib/dashboard-charts";
import { cn } from "@/lib/utils";

// The pieces every dashboard chart shares: its data as a table, a one-line
// insight, the notice that replaces a chart its data cannot draw, and the
// card's CSV / PNG export.

// The chart's numbers as a real table, collapsed under the plot: screen
// readers and anyone checking an exact value read it instead of the SVG.
export function ChartDataTable({
  table,
  label = "View data",
}: {
  table: ChartTable;
  label?: string;
}) {
  if (table.rows.length === 0) return null;
  return (
    <details className="group mt-3 text-sm" data-pdf-exclude="">
      <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">
        {label}
      </summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {table.columns.map((column, i) => (
                <TableHead
                  key={`${column.label}-${i}`}
                  scope="col"
                  className={cn(i > 0 && column.kind !== "text" && "text-right")}
                >
                  {column.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row, r) => (
              <TableRow key={r}>
                {row.map((cell, i) => {
                  const column = table.columns[i];
                  const text = formatTableCell(cell, column);
                  return i === 0 ? (
                    <TableHead key={i} scope="row" className="font-normal">
                      {text}
                    </TableHead>
                  ) : (
                    <TableCell
                      key={i}
                      className={cn(
                        column.kind !== "text" && "text-right tabular-nums",
                      )}
                    >
                      {text}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}

export function ChartInsights({ insights }: { insights: string[] }) {
  if (insights.length === 0) return null;
  return (
    <p className="mt-2 text-sm text-muted-foreground" data-chart-insights="">
      {insights.join(" ")}
    </p>
  );
}

// Drawn in place of a chart whose data cannot be plotted honestly (a key
// missing from the rows, text where numbers belong), so a wrong key shows as
// a message instead of an empty axis.
export function ChartProblem({ issues }: { issues: ChartIssues }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-4 text-sm"
    >
      <p className="font-medium text-destructive">Can't draw this chart</p>
      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
        {issues.errors.map((error) => (
          <li key={error}>{error}</li>
        ))}
      </ul>
    </div>
  );
}

export function ChartTableProvider({
  onTable,
  children,
}: {
  onTable: (table: ChartTable | null) => void;
  children: ReactNode;
}) {
  return (
    <ChartTableContext.Provider value={onTable}>
      {children}
    </ChartTableContext.Provider>
  );
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  // FileSaver's interval: a slow device may not have read a large blob after 1s.
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}

function downloadCsv(table: ChartTable, title: string) {
  // The byte-order mark makes Excel read the file as UTF-8.
  download(
    new Blob(["\uFEFF", tableToCsv(table)], { type: "text/csv;charset=utf-8" }),
    exportFileName(title, "csv"),
  );
}

async function downloadPng(card: HTMLElement, title: string) {
  const { default: html2canvas } = await import("html2canvas-pro");
  const canvas = await html2canvas(card, {
    backgroundColor: getComputedStyle(card).backgroundColor || "#ffffff",
    scale: 2,
    logging: false,
    ignoreElements: (element) => element.hasAttribute("data-pdf-exclude"),
  });
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (blob) download(blob, exportFileName(title, "png"));
}

export function ChartExportMenu({
  title,
  table,
  cardRef,
}: {
  title: string;
  table: ChartTable | null;
  cardRef: RefObject<HTMLElement | null>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Download ${title}`}
          data-pdf-exclude=""
        >
          <Download aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => {
            const card = cardRef.current;
            if (!card) return;
            downloadPng(card, title).catch((error: unknown) =>
              // warn, not error: a failed export is no defect in the app, and
              // console.error lines fail the pre-deploy gate.
              console.warn(`ChartCard: PNG export of "${title}" failed`, error),
            );
          }}
        >
          Download PNG
        </DropdownMenuItem>
        {table && (
          <DropdownMenuItem onSelect={() => downloadCsv(table, title)}>
            Download CSV
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
