import { useRef, useState, type ReactNode } from "react";
import { ChartColumn } from "lucide-react";

import {
  ChartExportMenu,
  ChartTableProvider,
} from "@/components/dashboard/chart-extras";
import { FreshnessBadge } from "@/components/dashboard/freshness-badge";
import { SlowQueryHint } from "@/components/dashboard/slow-query-hint";
import { EmptyState, ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChartTable } from "@/lib/dashboard-charts";
import { toDateValue } from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";

// Card frame for one chart or table: title, description, freshness and
// actions in the header; loading, error and empty states replace the body
// (in that order of precedence), so a chart never renders on bad data.
// A TrendChart, BarBreakdown or ShareChart inside hands the card its data,
// and the header then offers Download PNG / CSV.
export function ChartCard({
  title,
  description,
  loading,
  error,
  empty,
  emptyMessage = "No data for this selection",
  refreshedAt,
  actions,
  slowAfterMs,
  onRetry,
  exportTable,
  children,
  className,
}: {
  title: string;
  description?: string;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  refreshedAt?: Date | string | number | null;
  actions?: ReactNode;
  // How long a load runs before "Running query… N s" appears (default 5 s).
  slowAfterMs?: number;
  // Shown as a Retry button in the error state only; never put Retry in `actions`.
  onRetry?: () => void;
  // The data offered as CSV when the card's content is not one of the
  // dashboard charts (which supply their own).
  exportTable?: ChartTable | null;
  children: ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [chartTable, setChartTable] = useState<ChartTable | null>(null);
  const table = exportTable ?? chartTable;
  const showing = !loading && !error && !empty;
  let body: ReactNode = (
    <ChartTableProvider onTable={setChartTable}>{children}</ChartTableProvider>
  );
  if (loading) {
    body = (
      <div role="status" aria-label={`Loading ${title}`} className="space-y-2">
        <Skeleton className="h-60 w-full rounded-lg" />
        <SlowQueryHint afterMs={slowAfterMs} />
      </div>
    );
  } else if (error) {
    body = (
      <ErrorState
        title="Couldn't load this view"
        description={error}
        action={
          onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Retry
            </Button>
          )
        }
        className="py-10"
      />
    );
  } else if (empty) {
    body = (
      <EmptyState icon={ChartColumn} title={emptyMessage} className="py-10" />
    );
  }

  return (
    <Card ref={cardRef} className={cn("gap-4", className)}>
      <CardHeader>
        <CardTitle>
          <h3>{title}</h3>
        </CardTitle>
        {(description || toDateValue(refreshedAt)) && (
          <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {description && <span>{description}</span>}
            <FreshnessBadge refreshedAt={refreshedAt} />
          </CardDescription>
        )}
        {(actions || (showing && table)) && (
          <CardAction className="flex items-center gap-1">
            {actions}
            {showing && table && (
              <ChartExportMenu title={title} table={table} cardRef={cardRef} />
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
