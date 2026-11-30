import { isSameDay } from "date-fns";
import { Calendar as CalendarIcon, RotateCcw } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { DateRange as DayPickerRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DEFAULT_DATE_RANGE_PRESETS,
  formatDateRange,
  type DateRange,
  type DateRangePreset,
  wholeDayRange,
} from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";

// Horizontal, wrapping row of filters above a dashboard. Keep filter state in
// the page (or a store) and derive every card from it.
export function FilterBar({
  children,
  onReset,
  className,
}: {
  children: ReactNode;
  onReset?: () => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Filters"
      className={cn(
        "flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3",
        className,
      )}
    >
      {children}
      {onReset && (
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onReset}>
          <RotateCcw aria-hidden="true" />
          Reset filters
        </Button>
      )}
    </div>
  );
}

function sameRange(a: DateRange, b: DateRange): boolean {
  return isSameDay(a.from, b.from) && isSameDay(a.to, b.to);
}


export function DateRangeFilter({
  value,
  onChange,
  presets = DEFAULT_DATE_RANGE_PRESETS,
  label = "Date range",
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  presets?: DateRangePreset[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DayPickerRange | undefined>(undefined);
  const activePreset = presets.find((p) => sameRange(p.range(), value));

  const commit = (range: DateRange) => {
    onChange(wholeDayRange(range.from, range.to));
    setDraft(undefined);
    setOpen(false);
  };

  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setDraft(undefined);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="justify-start font-normal"
            aria-label={`${label}: ${activePreset?.label ?? formatDateRange(value)}`}
          >
            <CalendarIcon aria-hidden="true" />
            {activePreset?.label ?? formatDateRange(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-auto flex-col gap-2 p-2 sm:flex-row">
          <div className="flex flex-col gap-1 sm:w-36" aria-label="Presets" role="group">
            {presets.map((preset) => (
              <Button
                key={preset.label}
                variant={preset === activePreset ? "secondary" : "ghost"}
                size="sm"
                className="justify-start"
                aria-pressed={preset === activePreset}
                onClick={() => commit(preset.range())}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <Calendar
            mode="range"
            numberOfMonths={1}
            defaultMonth={draft?.from ?? value.from}
            selected={draft ?? { from: value.from, to: value.to }}
            onSelect={(_range, day) => {
              const start = draft?.from;
              if (!start) {
                setDraft({ from: day, to: undefined });
              } else {
                commit({ from: start, to: day });
              }
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

// Native select: accessible, mobile-friendly and allows "" as the "All" value.
export function SelectFilter({
  label,
  value,
  options,
  onChange,
  allLabel,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  allLabel?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <NativeSelect
        id={id}
        size="sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {allLabel !== undefined && (
          <NativeSelectOption value="">{allLabel}</NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
