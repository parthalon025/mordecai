import type { ReactNode } from "react";

import "@/components/dashboard/dashboard-theme.css";
import { FreshnessBadge } from "@/components/dashboard/freshness-badge";
import { cn } from "@/lib/utils";

// Outer frame of a dashboard page: the scoped dashboard theme, a tinted
// full-height canvas, a centred max width and even spacing between sections.
export function DashboardPage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("dashboard-root min-h-full", className)}>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6">
        {children}
      </div>
    </div>
  );
}

// 12-column dashboard grid: one column on small screens, 12 from `lg`. Every
// child sets its own width with `lg:col-span-*` (KPI: 3, half: 6, full: 12);
// a child without one takes a single column on large screens.
export function DashboardGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-12", className)}>
      {children}
    </div>
  );
}

// Page title row for a dashboard: title, optional description and freshness,
// and an actions slot (export, refresh) on the right.
export function DashboardHeader({
  title,
  description,
  refreshedAt,
  actions,
}: {
  title: string;
  description?: string;
  refreshedAt?: Date | string | number | null;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
        <FreshnessBadge refreshedAt={refreshedAt} />
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
