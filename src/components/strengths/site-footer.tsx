import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Building2, ExternalLink, Mail, MessageSquare, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "@/components/strengths/primitives";
import { D20 } from "@/components/strengths/easter-eggs";
import { SkinPicker, useSkin } from "@/components/strengths/skin-frame";
import { useFun } from "@/lib/fun";
import { useAppStore } from "@/lib/store";
import { safeUrl } from "@/lib/safe-url";
import { APP_VERSION, formatVersion } from "@/lib/versions";
import { fill } from "@/lib/skin";

const CREATOR = {
  name: "Justin McFarland",
  // wording-ok: the creator's employer and address, not a Company model
  role: "Military Affairs, Microsoft",
  // wording-ok: the creator's address
  email: "b-jmcfarland@microsoft.com",
  linkedin: "https://www.linkedin.com/in/justin-mcfarland-profile",
};

const teamsChat = `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(CREATOR.email)}`;
const feedbackMail = `mailto:${CREATOR.email}?subject=${encodeURIComponent("Mordecai feedback")}`;

function ContactLink({ href, icon: Icon, label, detail }: { href: string; icon: typeof Mail; label: string; detail: string }) {
  const url = safeUrl(href) ?? (href.startsWith("mailto:") ? href : undefined);
  if (!url) return null;
  const external = url.startsWith("http");
  return (
    <a
      href={url}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer noopener" : undefined}
      className="flex items-center gap-3 rounded-lg border p-3 hover:border-primary/60 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      {external && (
        <>
          <ExternalLink aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="sr-only">(opens in a new tab)</span>
        </>
      )}
    </a>
  );
}

function CreatorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const skin = useSkin();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Get to know the creator</DialogTitle>
          <DialogDescription>The person behind Mordecai</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-4">
          <Avatar name={CREATOR.name} size="lg" active />
          <div>
            <p className="text-lg font-bold">{CREATOR.name}</p>
            <p className="text-sm text-muted-foreground">{CREATOR.role}</p>
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <p>
            {fill("Justin built Mordecai to help managers turn strengths reports into everyday leadership: better {duel:many,plain} and {battle:many,plain}, stronger partnerships and {party:many} where people do more of what they do best.")}
          </p>
          {/* The book and the game behind the Dungeon Skin; a Skin without flourishes doesn't mention them. */}
          {skin.flourishes && (
            <p className="text-muted-foreground">
              {/* wording-ok: the Dungeon Skin's own story, shown only with its flourishes */}
              The dungeon theme is a nod to <span className="italic">Dungeon Crawler Carl</span> and tabletop RPGs: every crew at work is a party, and every party needs a good game guide.
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <ContactLink href={CREATOR.linkedin} icon={UserRound} label="Connect on LinkedIn" detail="linkedin.com/in/justin-mcfarland-profile" />
          <ContactLink href={teamsChat} icon={MessageSquare} label="Chat in Teams" detail={CREATOR.email} />
          <ContactLink href={feedbackMail} icon={Mail} label="Email feedback or ideas" detail={CREATOR.email} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SiteFooter() {
  const [creatorOpen, setCreatorOpen] = useState(false);
  const setWhatsNewOpen = useAppStore((s) => s.setWhatsNewOpen);
  const fun = useFun((s) => s.enabled);
  const skin = useSkin();
  const setFun = useFun((s) => s.setEnabled);
  const late = (() => {
    const h = new Date().getHours();
    return h >= 19 || h < 5;
  })();
  return (
    <footer className="relative z-30 border-t bg-card px-4 py-3 text-sm lg:px-6" data-pdf-exclude>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">
            Mordecai · strengths playbook · <span className="normal-case">{formatVersion(APP_VERSION)}</span>
          </span>
          <Button size="sm" variant="ghost" onClick={() => setCreatorOpen(true)}>
            <UserRound aria-hidden="true" className="size-4" />
            Get to know the creator
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setWhatsNewOpen(true)}>
            <Sparkles aria-hidden="true" className="size-4" />
            What's new
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link to="/handbook">
              <BookOpen aria-hidden="true" className="size-4" />
              Player's handbook
            </Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link to="/company">
              <Building2 aria-hidden="true" className="size-4" />
              Company file
            </Link>
          </Button>
          <a href={feedbackMail} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Send feedback
          </a>
        </div>
        <div className="flex items-center gap-3">
          {fun && late && <span className="hidden text-xs text-muted-foreground md:inline">{fill("The safe room is open. Log off soon, {crawler}.")}</span>}
          <D20 />
          <SkinPicker />
          {/* Dungeon extras switches a Skin's flourishes, so a Skin without them doesn't offer it. */}
          {skin.flourishes && (
            <span className="flex items-center gap-2">
              <Switch id="fun-mode" checked={fun} onCheckedChange={setFun} aria-label={fill("{DungeonExtras}")} />
              <Label htmlFor="fun-mode" className="text-xs font-normal text-muted-foreground" title="Achievements, game-guide tips and a secret code (Alt+Shift+D)">
                {fill("{DungeonExtras}")}
              </Label>
            </span>
          )}
        </div>
      </div>
      <CreatorDialog open={creatorOpen} onOpenChange={setCreatorOpen} />
    </footer>
  );
}
