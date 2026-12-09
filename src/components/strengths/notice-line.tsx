import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A dismissible line at the top of every page: the new-version notice (whats-new.tsx) and the left-out Skin
 * notice (skin-frame.tsx) share it. Its caller owns when it shows (never in Presenting mode) and the empty live
 * region it sits in, so a line is announced when it appears.
 */
export function NoticeLine({ icon: Icon, children, dismissLabel, onDismiss }: { icon: LucideIcon; children: ReactNode; dismissLabel: string; onDismiss: () => void }) {
  return (
    <div className="relative z-10 flex items-center gap-2 border-b bg-muted px-4 py-1.5 text-xs lg:px-6" data-pdf-exclude>
      <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1">{children}</p>
      <Button variant="ghost" size="icon-sm" aria-label={dismissLabel} title="Dismiss" onClick={onDismiss}>
        <X aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
