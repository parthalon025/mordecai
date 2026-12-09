import { useRef, useState, type ReactNode } from "react";
import { whenSettled } from "@/lib/settled";

/**
 * Wraps an export button so a click made while the page is still moving (the strength wheel growing in) waits for
 * it to settle and then goes ahead, instead of the capture failing with "PDF export failed". The button itself is
 * the locked PdfExportButton; this catches the click before it gets there and re-sends it once the page is still.
 */
export function ExportWhenSettled({ children }: { children: ReactNode }) {
  const [waiting, setWaiting] = useState(false);
  const pending = useRef(false);
  return (
    <span
      className="contents"
      data-waiting={waiting || undefined}
      onClickCapture={(e) => {
        if (document.documentElement.getAttribute("data-settled") !== "false") return;
        const button = (e.target as HTMLElement).closest("button");
        if (!button) return;
        e.stopPropagation();
        e.preventDefault();
        if (pending.current) return;
        pending.current = true;
        setWaiting(true);
        void whenSettled().then(() => {
          pending.current = false;
          setWaiting(false);
          button.click();
        });
      }}
    >
      {children}
    </span>
  );
}
