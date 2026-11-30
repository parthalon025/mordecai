import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Line, LineChart } from "recharts";

import { FreshnessBadge } from "@/components/dashboard/freshness-badge";
import { SlowQueryHint } from "@/components/dashboard/slow-query-hint";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChartContainer } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatMetric,
  formatPercentChange,
  percentChange,
  type MetricFormat,
} from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";

// One headline number with its change against a previous period and an
// optional sparkline. The delta carries an arrow and a sign, not only colour.
export function KpiCard({
  label,
  value,
  format = "number",
  currency,
  previous,
  deltaLabel,
  goodDirection = "up",
  trend,
  loading,
  error,
  refreshedAt,
  slowAfterMs,
  onRetry,
  className,
}: {
  label: string;
  value: number | null | undefined;
  format?: MetricFormat;
  currency?: string;
  previous?: number | null;
  deltaLabel?: string;
  goodDirection?: "up" | "down";
  trend?: number[];
  loading?: boolean;
  error?: string | null;
  refreshedAt?: Date | string | number | null;
  // How long a load runs before "Running query… N s" appears (default 5 s).
  slowAfterMs?: number;
  // Shown as a Retry button in the error state only.
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <Card className={cn("gap-3 py-5", className)}>
      <CardHeader className="px-5">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          <h3>{label}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 px-5">
        {loading ? (
          <div
            role="status"
            aria-label={`Loading ${label}`}
            className="space-y-2"
          >
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-36" />
            <SlowQueryHint afterMs={slowAfterMs} />
          </div>
        ) : error ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        ) : (
          <>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {formatMetric(value, format, currency)}
            </p>
            {(previous !== undefined || deltaLabel) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {previous !== undefined && (
                  <DeltaChip
                    change={percentChange(value, previous)}
                    goodDirection={goodDirection}
                  />
                )}
                {deltaLabel && (
                  <span className="text-muted-foreground">{deltaLabel}</span>
                )}
              </div>
            )}
            {trend && trend.length > 1 && (
              <Sparkline
                label={label}
                values={trend}
                format={format}
                currency={currency}
              />
            )}
          </>
        )}
        <FreshnessBadge refreshedAt={refreshedAt} />
      </CardContent>
    </Card>
  );
}

function DeltaChip({
  change,
  goodDirection,
}: {
  change: number | null;
  goodDirection: "up" | "down";
}) {
  const direction =
    change === null || change === 0 ? "flat" : change > 0 ? "up" : "down";
  const tone =
    direction === "flat"
      ? "neutral"
      : direction === goodDirection
        ? "good"
        : "bad";
  const Icon =
    direction === "up"
      ? ArrowUpRight
      : direction === "down"
        ? ArrowDownRight
        : Minus;
  const spoken =
    change === null
      ? "No comparison"
      : direction === "up"
        ? "Up"
        : direction === "down"
          ? "Down"
          : "No change";
  return (
    <span
      data-direction={direction}
      data-tone={tone}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium tabular-nums",
        tone === "good" &&
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        tone === "bad" && "bg-destructive/10 text-destructive",
        tone === "neutral" && "bg-muted text-muted-foreground",
      )}
    >
      {change !== null && <Icon className="size-3.5" aria-hidden="true" />}
      <span className="sr-only">{spoken} </span>
      {formatPercentChange(change)}
    </span>
  );
}

function Sparkline({
  label,
  values,
  format,
  currency,
}: {
  label: string;
  values: number[];
  format: MetricFormat;
  currency?: string;
}) {
  const data = values.map((value, index) => ({ index, value }));
  return (
    <ChartContainer
      config={{ value: { label, color: "var(--chart-1)" } }}
      className="aspect-auto h-10"
      role="img"
      aria-label={`${label} trend over ${values.length} periods, from ${formatMetric(values[0], format, currency)} to ${formatMetric(values[values.length - 1], format, currency)}`}
    >
      <LineChart data={data} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
        <Line
          type="monotone"
          dataKey="value"
          stroke="var(--color-value)"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
