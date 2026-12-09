import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { copyNotice, copyText, MANUAL_LABEL, type CopyOutcome } from "@/lib/copy-text";
import { saveTextFile } from "@/lib/save-file";

// The one "Copy" button (rules in @/lib/copy-text). It says "copied" only when the text reached the clipboard.
// When the browser refuses, it shows the text in a box, focused and selected, to copy by hand with Ctrl+C or Cmd+C.
// The box shows the text as it is now, not as it was at the click, so what is copied or saved by hand is never older than the page.
// Render it as a child of a wrapping flex row: the box takes its own line (w-full), so put the button last in the row or the box after the row.

interface CopyButtonProps extends Omit<ComponentProps<typeof Button>, "onClick" | "asChild" | "children"> {
  /** The text, or a function that builds it when the button is clicked. */
  text: string | (() => string);
  /** What is being copied, as a noun phrase with its article: "The Copilot brief". */
  what: string;
  /** Shown with the success toast: what to do next. */
  hint?: string;
  /** Replaces the default label of the box shown when the browser refuses. */
  manualLabel?: string;
  /** Adds "Save as <file>" to that box, for text that is also fine as a file. */
  file?: string;
  /** Tells the caller what happened, for its own status line. The box closes by itself while the button is disabled, so whatever disables it also sets the status line. */
  onOutcome?: (outcome: CopyOutcome, status: string) => void;
  children: ReactNode;
}

export function CopyButton({ text, what, hint, manualLabel, file, onOutcome, children, type = "button", ...button }: CopyButtonProps) {
  const areaId = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  // null: no box. A number: the box is open, and a new number per refusal makes a second refusal select the text again.
  const [manual, setManual] = useState<number | null>(null);
  const textNow = () => (typeof text === "function" ? text() : text);

  useEffect(() => {
    if (manual === null) return;
    area.current?.focus();
    area.current?.select();
  }, [manual]);

  // A button that cannot copy right now has nothing to show: close, so the box does not come back with the button.
  const open = manual !== null && !button.disabled;
  if (manual !== null && !open) setManual(null);
  const shown = open ? textNow() : "";

  function onClick() {
    // Called straight from the click: the copy event needs the click's user activation (see @/lib/copy-text).
    void copyText(textNow()).then((outcome) => {
      const notice = copyNotice(outcome, what, hint);
      if (notice.toast) {
        setManual(null);
        toast.success(notice.toast.title, notice.toast.description ? { description: notice.toast.description } : undefined);
      } else setManual((n) => (n ?? 0) + 1);
      onOutcome?.(outcome, notice.status);
    });
  }

  return (
    <>
      <Button {...button} type={type} onClick={onClick}>
        {children}
      </Button>
      {open && (
        <div className="mt-1 w-full basis-full space-y-1">
          <Label htmlFor={areaId} className="text-xs leading-snug font-normal">
            {manualLabel ?? MANUAL_LABEL}
          </Label>
          <Textarea ref={area} id={areaId} readOnly value={shown} spellCheck={false} className="h-40 field-sizing-fixed font-mono text-xs" onFocus={(e) => e.target.select()} />
          {file && (
            <Button type="button" size="sm" variant="outline" onClick={() => saveTextFile(shown, file)}>
              <Download aria-hidden="true" className="size-4" />
              Save as {file}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
