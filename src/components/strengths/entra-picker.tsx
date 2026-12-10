import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Command as CommandPrimitive } from "cmdk";
import { Button } from "@/components/ui/button";
import { Command, CommandItem, CommandList } from "@/components/ui/command";
import { Avatar } from "@/components/strengths/primitives";
import { SEARCH_DELAY_MS, SEARCH_FRESH_MS, SEARCH_MIN_LETTERS, searchPeople, type DirectoryPerson } from "@/lib/directory";
import { pickerView } from "@/lib/crawler-intake";
import { cn } from "@/lib/utils";

// The Name box that searches Entra ID: a combobox with its results as a listbox (cmdk owns the arrow keys and Enter), the picked person
// with a Change button, and what crawler-intake's pickerView says under it, announced to screen readers. The Add dialog and the Crawler
// page's pick share it, with the same minimum letters, result count and delay (one constant each, in the directory module).

const CLOSE_RESULTS = "entra-picker-close-results";

/**
 * For a dialog holding a picker, as its content's `onEscapeKeyDown`: Escape in the picker closes its open results first, and only a
 * second Escape closes the dialog (keys go through the dialog and cmdk, never a key listener of ours).
 */
export function escapeClosesResults(event: KeyboardEvent): void {
  const open = event.target instanceof Element ? event.target.closest("[data-results-open]") : null;
  if (!open) return;
  event.preventDefault();
  open.dispatchEvent(new Event(CLOSE_RESULTS));
}

function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function EntraPicker({
  search,
  pick,
  onSearch,
  onPick,
  onChange,
  label = "Name",
  autoFocus,
}: {
  search: string;
  pick: DirectoryPerson | null;
  onSearch: (text: string) => void;
  onPick: (person: DirectoryPerson) => void;
  /** Change: drop the pick and search again (the box takes focus). */
  onChange: () => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const statusId = `entra-status-${useId()}`;
  const input = useRef<HTMLInputElement>(null);
  const typed = search.trim();
  const term = useDebounced(typed, SEARCH_DELAY_MS);
  const results = useQuery({
    queryKey: ["dir", "search", term.toLowerCase()],
    queryFn: () => searchPeople(term),
    enabled: !pick && term.length >= SEARCH_MIN_LETTERS,
    staleTime: SEARCH_FRESH_MS,
    retry: 0,
  });
  // The results belong to the text on screen only once the delay has passed.
  const current = term === typed && term.length >= SEARCH_MIN_LETTERS;
  const view = pickerView({
    search,
    pick,
    results: { data: current ? results.data : undefined, isPending: !current || results.isPending, error: current ? results.error : null },
  });
  const people = view.kind === "results" ? view.people : [];
  const choose = (id: string) => {
    const p = results.data?.find((x) => x.id === id);
    if (p) onPick(p);
  };
  // Escape closes the results (escapeClosesResults, from the dialog); typing again opens them.
  const root = useRef<HTMLDivElement>(null);
  const [closedAt, setClosedAt] = useState<string | null>(null);
  const open = people.length > 0 && closedAt !== search;
  useEffect(() => {
    const el = root.current;
    const close = () => setClosedAt(search);
    el?.addEventListener(CLOSE_RESULTS, close);
    return () => el?.removeEventListener(CLOSE_RESULTS, close);
  }, [search]);

  return (
    <div ref={root} className="min-w-0 space-y-1.5" data-results-open={open || undefined}>
      <Command shouldFilter={false} label={label} className="h-auto overflow-visible bg-transparent text-foreground">
        <span aria-hidden="true" className="text-sm font-medium leading-none">
          {label}
        </span>
        <CommandPrimitive.Input
          ref={input}
          value={search}
          onValueChange={onSearch}
          autoFocus={autoFocus}
          placeholder="Search Entra ID by name or sign-in address"
          aria-describedby={statusId}
          className={cn(
            "mt-1.5 h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none placeholder:text-muted-foreground md:text-sm dark:bg-input/30",
            "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          )}
        />
        {open && (
          <CommandList aria-label="People in Entra ID" className="mt-1 max-h-72 space-y-1">
            {people.map((m) => (
              <CommandItem key={m.id} value={m.id} onSelect={choose} className="mt-1 flex min-w-0 cursor-pointer gap-3 rounded-md border bg-card px-2 py-1.5">
                <Avatar name={m.name} entraId={m.id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere font-medium">{m.name}</span>
                  {m.detail && <span className="block wrap-anywhere text-xs text-muted-foreground">{m.detail}</span>}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        )}
      </Command>
      {view.kind === "picked" && (
        <div className="flex min-w-0 items-center gap-3 rounded-md border bg-card px-2 py-1.5" data-testid="entra-pick">
          <Avatar name={view.person.name} entraId={view.person.id} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block wrap-anywhere text-sm font-medium">{view.person.name}</span>
            {view.person.detail && <span className="block wrap-anywhere text-xs text-muted-foreground">{view.person.detail}</span>}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 shrink-0"
            onClick={() => {
              onChange();
              input.current?.focus();
            }}
            aria-label={`Change from ${view.person.name}`}
          >
            Change
          </Button>
        </div>
      )}
      <p id={statusId} role="status" aria-live="polite" className={cn("text-xs", view.kind === "unreachable" ? "font-medium text-destructive" : "text-muted-foreground")}>
        {view.sentence}
      </p>
    </div>
  );
}
