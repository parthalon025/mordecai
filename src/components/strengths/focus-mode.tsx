import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Focus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSaveTeamSettings, useTeamSettings } from "@/hooks/use-team-data";
import { useAppShortcut, useShortcutScope } from "@/components/shortcut-provider";
import { useFocusActive, useFocusMode } from "@/lib/focus-mode";

/**
 * Mounted once in the app shell: a new page clears the focus and the saved
 * setting is applied. The "Show everything" control lives in the focused
 * section's header (see Disclosure), so it never covers anything.
 */
export function FocusModeLayer() {
  const settings = useTeamSettings();
  const setEnabled = useFocusMode((s) => s.setEnabled);
  const dispatch = useFocusMode((s) => s.dispatch);
  const { pathname, search } = useLocation();
  const saved = settings.data?.focusMode;
  useEffect(() => {
    if (saved !== undefined) setEnabled(saved);
  }, [saved, setEnabled]);
  useEffect(() => dispatch({ type: "navigate" }), [pathname, search, dispatch]);
  return null;
}

/**
 * Page-wide Esc while something has focus: spread the result on the app's
 * outer element. Registered only while focus mode is active, so Esc is free
 * for everything else the rest of the time; dialogs keep their own Esc.
 * Sections also catch Esc themselves (useFocusProps), for inner shortcut scopes.
 */
export function useFocusModeScope() {
  const scope = useShortcutScope("focus-mode");
  const active = useFocusActive();
  const dispatch = useFocusMode((s) => s.dispatch);
  useAppShortcut(
    "Escape",
    () => {
      if (!document.querySelector("[role=dialog],[role=alertdialog]")) dispatch({ type: "escape" });
    },
    { scope, enabled: active, enableOnFormTags: true, preventDefault: false, description: "Show every section again" },
  );
  return scope.bindings;
}

/** Top-bar switch for the Focus mode setting, saved with the Party settings. */
export function FocusModeToggle() {
  const on = useFocusMode((s) => s.enabled);
  const setEnabled = useFocusMode((s) => s.setEnabled);
  const save = useSaveTeamSettings();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-pressed={on}
      aria-label="Focus mode"
      title={on ? "Focus mode: other sections fade while one is open. Select to turn off." : "Focus mode is off. Select to fade other sections while one is open."}
      onClick={() => {
        setEnabled(!on);
        save.mutate({ focusMode: !on });
      }}
    >
      <Focus aria-hidden="true" className="size-4" />
    </Button>
  );
}
