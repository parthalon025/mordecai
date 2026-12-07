import { Fragment, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { Castle, Crosshair, Dices, Flag, Handshake, House, Puzzle, Shield, Swords, Target, User, Users, type LucideIcon } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useChooseSkin, useCompany } from "@/hooks/use-company";
import { activeSkin, productName, subscribeSkin, type IconName, type Look, type Skin } from "@/lib/skin";

// The Skin on screen: its look on the page, its words in every screen below, and the picker.

/** The Skin the Manager sees, re-rendering on every switch. */
export function useSkin(): Skin {
  return useSyncExternalStore(subscribeSkin, activeSkin);
}

/** The lucide icon for each icon name a Skin may choose. */
export const SKIN_ICONS: Record<IconName, LucideIcon> = { Castle, Flag, Shield, Swords, Crosshair, Dices, House, Users, User, Handshake, Target, Puzzle };

/** Puts a Skin's look on the page: light or dark, its colour tokens, and how announcer text is set. */
function applyLook(look: Look) {
  const root = document.documentElement;
  root.classList.toggle("dark", look.scheme === "dark");
  root.style.colorScheme = look.scheme;
  for (const [token, value] of Object.entries(look.tokens)) root.style.setProperty(`--${token}`, value);
  root.dataset.announcer = look.announcer.caps ? `${look.announcer.font}-caps` : look.announcer.font;
}

/**
 * Shows everything below in the Skin in use. A switch puts the new look on the page and draws every
 * screen again from scratch, so each word is read afresh from the new Skin. The Company admin's editor
 * is the exception: a save that changes the company's default Skin must not throw away the editor and
 * its "Saved" notice, so there the new words arrive when the Company admin moves on.
 */
export function SkinFrame({ children }: { children: ReactNode }) {
  const skin = useSkin();
  const { pathname } = useLocation();
  useLayoutEffect(() => applyLook(skin.look), [skin]);
  return <Fragment key={pathname === "/company" ? "company-file" : skin.id}>{children}</Fragment>;
}

/** The Skin picker: the Skins the company offers. Shown only when there's more than one. */
export function SkinPicker() {
  const company = useCompany();
  const skin = useSkin();
  const choose = useChooseSkin();
  const skins = company.data?.status === "ready" ? company.data.skins : [];
  if (skins.length < 2) return null;
  return (
    <span className="flex items-center gap-2">
      <Label htmlFor="skin-picker" className="text-xs font-normal text-muted-foreground">
        Skin
      </Label>
      <NativeSelect
        id="skin-picker"
        size="sm"
        value={skin.id}
        disabled={choose.isPending}
        onChange={(e) =>
          choose.mutate(e.target.value, {
            onError: () => toast.error(`${productName()} couldn't save your Skin to OneDrive. Try again in a moment.`),
          })
        }
      >
        {skins.map((s) => (
          <NativeSelectOption key={s.id} value={s.id}>
            {s.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </span>
  );
}
