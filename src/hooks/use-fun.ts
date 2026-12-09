import { useRef } from "react";
import { useAppShortcut } from "@/components/shortcut-provider";
import { achieve, useFun } from "@/lib/fun";
import { fill } from "@/lib/skin";

/** The secret code for the extras' easter egg: Alt+Shift+D. */
export const SECRET_SHORTCUT = "alt+shift+d";

export function useSecretCode() {
  useAppShortcut(SECRET_SHORTCUT, () => achieve("konami"), { description: fill("{DungeonExtras}: the secret code") });
}

/** Clicking the logo summons the game guide; ten clicks earns his attention. */
export function useLogoQuips() {
  const clicks = useRef(0);
  const quip = useFun((s) => s.quip);
  return () => {
    clicks.current += 1;
    if (clicks.current === 10) achieve("annoy-guide");
    else if (clicks.current % 3 === 0) quip();
  };
}

