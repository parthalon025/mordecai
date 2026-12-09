import { Fragment, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Palette } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { NoticeLine } from "@/components/strengths/notice-line";
import { useChooseSkin, useCompany } from "@/hooks/use-company";
import { usePresenting } from "@/lib/presenting";
import { activeSkin, productName, subscribeSkin, type Look, type Skin } from "@/lib/skin";
import { dismissSkinNotice, dismissedSkinNotices, skinNotice, skinNoticeText } from "@/lib/skin-notice";
import { listOf } from "@/lib/text";
import { browserStorage } from "@/lib/update-check";

// The Skin on screen: its look on the page, its words in every screen below, the picker, and the notice that
// says when the app left out a Skin the company offers.

/** The Skin the Manager sees, re-rendering on every switch. */
export function useSkin(): Skin {
  return useSyncExternalStore(subscribeSkin, activeSkin);
}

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

/**
 * The line at the top of every page when the app left out a Skin the company offers (out of date, or with a
 * problem): it names the Skin and says to ask the Company admin, who alone sees the file's problems. Never on a
 * shared screen (hidden in Presenting mode); dismissed, it stays away for that Skin in that version of the
 * company file (src/lib/skin-notice.ts).
 */
export function SkinNotice() {
  const company = useCompany();
  const presenting = usePresenting((s) => s.on);
  const [dismissed, setDismissed] = useState(() => dismissedSkinNotices(browserStorage()));
  const notice = company.data?.status === "ready" ? skinNotice(company.data, dismissed) : null;
  return (
    // An empty live region from the first render, so the line is announced when it appears.
    <div role="status" aria-live="polite">
      {notice && !presenting && (
        <NoticeLine
          icon={Palette}
          dismissLabel={`Dismiss the notice about the ${notice.skins.length > 1 ? "Skins" : "Skin"} ${listOf(notice.skins.map((s) => `"${s.name}"`))}`}
          onDismiss={() => {
            dismissSkinNotice(browserStorage(), notice.keys);
            setDismissed([...dismissed, ...notice.keys]);
          }}
        >
          {skinNoticeText(notice, productName())}
        </NoticeLine>
      )}
    </div>
  );
}
