import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useMemo } from "react";

import { ChartCard } from "@/components/dashboard/chart-card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { maskEmailsRow } from "@/lib/dashboard-data";
import { tableExport } from "@/lib/dashboard-charts";

// Sortable, paginated detail table framed like a ChartCard. Columns are plain
// TanStack ColumnDefs; give a column `enableSorting: false` to lock its order.
export function DashboardTable<T>({
  title,
  columns,
  data,
  loading,
  error,
  pageSize = 10,
  emptyMessage = "No rows for this selection",
  refreshedAt,
  onRetry,
  className,
}: {
  title: string;
  columns: ColumnDef<T, unknown>[];
  data: T[];
  loading?: boolean;
  error?: string | null;
  pageSize?: number;
  emptyMessage?: string;
  refreshedAt?: Date | string | number | null;
  // Shown as a Retry button in the error state only.
  onRetry?: () => void;
  className?: string;
}) {
  // Free text (incident titles, comments) can carry email addresses; every
  // string in a row's fields and their plain nesting is masked before any cell,
  // custom renderer or tooltip sees it.
  const rows = useMemo(() => data.map(maskEmailsRow), [data]);
  const rowsPerPage = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10;
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: rowsPerPage } },
  });
  // Read on every render: the table instance is stable while its sorting and
  // rows change, so a memo keyed on it would export stale data.
  const exportTable = tableExport(table);
  const pageCount = table.getPageCount();

  return (
    <ChartCard
      title={title}
      loading={loading}
      error={error}
      empty={data.length === 0}
      emptyMessage={emptyMessage}
      refreshedAt={refreshedAt}
      onRetry={onRetry}
      exportTable={exportTable}
      className={className}
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      );
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : undefined
                      }
                    >
                      {header.column.getCanSort() && !header.isPlaceholder ? (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="-ml-2"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {content}
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden="true" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden="true" />
                          ) : (
                            <ArrowUpDown
                              aria-hidden="true"
                              className="opacity-50"
                            />
                          )}
                        </Button>
                      ) : (
                        content
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => {
                  const value = cell.getValue();
                  return (
                    <TableCell key={cell.id}>
                      {/* Cells never wrap, so long text is clipped here instead of
                          spilling over the next column; the full value is the hover title. */}
                      <div
                        // cut-ok: the full value is the hover title (no screen uses the dashboard kit today)
                        className="max-w-xs overflow-hidden text-ellipsis"
                        title={
                          typeof value === "string" || typeof value === "number"
                            ? String(value)
                            : undefined
                        }
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pageCount > 1 && (
        <nav
          aria-label={`${title} pages`}
          className="flex items-center justify-end gap-2 pt-3 text-sm text-muted-foreground"
        >
          <span>
            Page {table.getState().pagination.pageIndex + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </ChartCard>
  );
}
