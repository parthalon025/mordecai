import type { ComponentProps } from "react";
import { TabsList } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

/**
 * A horizontal tab row that wraps onto as many rows as its tabs need, at any width and in any Skin, so the
 * content below always starts under the last row. It composes the tab primitive's row (selection, focus,
 * keyboard and the muted background come from there) and overrides only its one-row height, under the same
 * horizontal-tabs scope so it wins, and each tab's share of that height: every tab keeps the one-line height
 * it has in a single row (the row's 36px less its padding and 1px), so tabs that fit on one row look as before.
 */
export function WrappingTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn(
        "max-w-full flex-wrap justify-start gap-y-1 group-data-[orientation=horizontal]/tabs:h-auto group-data-[orientation=horizontal]/tabs:min-h-9",
        "[&>[role=tab]]:h-[29px] [&>[role=tab]]:flex-none",
        className,
      )}
      {...props}
    />
  );
}
