import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { revealSection, useDisclosure } from "@/lib/disclosure";
import { HIDDEN_WHILE_PRESENTING, usePresenting } from "@/lib/presenting";
import { useFocusMode, useFocusProps } from "@/lib/focus-mode";
import { cn } from "@/lib/utils";

/**
 * A section that can collapse to its header, with a one-line summary while
 * closed, so each page leads with what matters and the rest is one click away.
 * The heading's name stays the section's title, the button follows the
 * disclosure pattern (aria-expanded and aria-controls), the manager's choice
 * is remembered, and a link to #id opens it. Opening it by hand puts it in
 * focus mode (the rest of the page fades; see lib/focus-mode).
 */
export function Disclosure({
  id,
  title,
  icon,
  summary,
  actions,
  defaultOpen = false,
  pdf = false,
  className,
  headingLevel = 2,
  private: isPrivate = false,
  children,
}: {
  id: string;
  title: ReactNode;
  icon?: ReactNode;
  /** Shown under the heading while the section is closed. */
  summary?: ReactNode;
  /** Buttons that stay available while closed (for example "Check for loot"). */
  actions?: ReactNode;
  defaultOpen?: boolean;
  /** Include in PDF captures. Off by default: collapsible sections are working views, not the report. */
  pdf?: boolean;
  className?: string;
  headingLevel?: 2 | 3;
  /** Private to the manager: hidden (not rendered) while Presenting mode is on. */
  private?: boolean;
  children: ReactNode;
}) {
  const presenting = usePresenting((s) => s.on);
  const hide = isPrivate && presenting;
  const stored = useDisclosure((s) => s.open[id]);
  const set = useDisclosure((s) => s.set);
  const open = stored === undefined ? defaultOpen : stored;
  const focusProps = useFocusProps(id);
  const dispatch = useFocusMode((s) => s.dispatch);
  const toggle = () => {
    set(id, !open);
    dispatch({ type: open ? "close" : "open", id });
  };
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === `#${id}`) revealSection(id);
  }, [hash, id]);
  const H = headingLevel === 3 ? "h3" : "h2";
  return (
    <section
      id={id}
      data-disclosure={id}
      aria-labelledby={`${id}-heading`}
      className={cn("scroll-mt-[calc(var(--chrome-h,0px)+4rem)] rounded-xl border bg-card p-4", className)}
      {...(pdf ? {} : { "data-pdf-exclude": "" })}
      {...focusProps}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <H id={`${id}-heading`} className={headingLevel === 3 ? "text-sm font-semibold" : "text-base font-semibold"}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-panel`}
            onClick={toggle}
            className="-mx-1 flex items-center gap-2 rounded px-1 text-left hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} />
            {icon}
            <span>{title}</span>
          </button>
        </H>
        {((actions && !hide) || focusProps["data-focus-look"] === "focused") && (
          <div className="flex flex-wrap items-center gap-2">
            {!hide && actions}
            {focusProps["data-focus-look"] === "focused" && (
              <Button size="sm" variant="ghost" onClick={() => dispatch({ type: "show-all" })}>
                Show everything
              </Button>
            )}
          </div>
        )}
      </div>
      {hide ? (
        <p data-private-placeholder="" className="mt-1 pl-6 text-xs text-muted-foreground">
          {HIDDEN_WHILE_PRESENTING}.
        </p>
      ) : (
        !open && summary && <div className="mt-1 pl-6 text-xs text-muted-foreground">{summary}</div>
      )}
      <div id={`${id}-panel`} hidden={!open}>
        {hide ? <p className="mt-2 text-sm text-muted-foreground">{HIDDEN_WHILE_PRESENTING}. Turn off Presenting in the top bar to see it.</p> : children}
      </div>
    </section>
  );
}

/** Open or close every collapsible section on the page at once. */
export function DisclosureControls({ className }: { className?: string }) {
  const setMany = useDisclosure((s) => s.setMany);
  const dispatch = useFocusMode((s) => s.dispatch);
  const all = (open: boolean) => {
    dispatch({ type: "show-all" });
    const ids = [...document.querySelectorAll<HTMLElement>("main [data-disclosure]")].map((el) => el.dataset.disclosure!).filter(Boolean);
    setMany(ids, open);
  };
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button size="sm" variant="ghost" onClick={() => all(true)}>
        <ChevronsUpDown aria-hidden="true" className="size-4" />
        Open all
      </Button>
      <Button size="sm" variant="ghost" onClick={() => all(false)}>
        <ChevronsDownUp aria-hidden="true" className="size-4" />
        Close all
      </Button>
    </div>
  );
}
