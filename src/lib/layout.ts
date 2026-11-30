// Page title rows stay visible while scrolling (on wider screens), just below
// the fixed top bar. --chrome-h is the top bar's height, set by the app shell.
export const STICKY_TITLE =
  "md:sticky md:top-[var(--chrome-h,0px)] z-20 -mx-4 -mt-4 border-b bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:-mx-6 lg:-mt-6 lg:px-6";

/** Grid columns from the small breakpoint up, by how many items a row holds (1 to 3), so no column is left empty. */
export const SM_COLS: Record<number, string> = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" };
/** The same from the medium breakpoint up. */
export const MD_COLS: Record<number, string> = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };
