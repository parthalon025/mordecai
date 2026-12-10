import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Bot, CircleHelp, RefreshCw } from "lucide-react";
import { useIsFetching } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { routes, type TopBarRoute } from "@/routes";
import { usePrefetchTeamData, useRefreshTeamData, useTeamSettings } from "@/hooks/use-team-data";
import { localToday } from "@/lib/day";
import { useAppStore } from "@/lib/store";
import { GESTALT_SET_UP } from "@/lib/gestalt-settings";
import { useSettledSignal } from "@/lib/settled";
import { useDeepLinks } from "@/lib/deep-link";
import { AgentPanel } from "@/components/strengths/agent-panel";
import { GuildScopeBar } from "@/components/strengths/guild-scope";
import { FunBanners } from "@/components/strengths/easter-eggs";
import { useLogoQuips, useSecretCode } from "@/hooks/use-fun";
import { SiteFooter } from "@/components/strengths/site-footer";
import { UpdateNotice, WhatsNew } from "@/components/strengths/whats-new";
import { GuildBackdrop } from "@/components/strengths/guild-badge";
import { useScope, useTerms } from "@/hooks/use-guilds";
import { useMe } from "@/hooks/use-directory";
import { Avatar } from "@/components/strengths/primitives";
import { GuildBadge } from "@/components/strengths/guild-badge";
import { IntakeWizard } from "@/components/strengths/intake-wizard";
import { GuildsProvider } from "@/components/strengths/guilds-provider";
import { CompanyGate } from "@/components/strengths/company-setup";
import { cn } from "@/lib/utils";
import { useRulebookSync } from "@/hooks/use-rulebook-sync";
import { useMatchOnRead } from "@/hooks/use-match-on-read";
import { newPagePaths } from "@/lib/versions";
import { PresentingBanner, PresentingToggle } from "@/components/strengths/private";
import { FocusModeLayer, FocusModeToggle, useFocusModeScope } from "@/components/strengths/focus-mode";
import { SkinFrame, SkinNotice, useSkin } from "@/components/strengths/skin-frame";
import { SKIN_ICONS } from "@/lib/skin-icons";
import { useExtraLines } from "@/lib/fun";
import { productName, word } from "@/lib/skin";

function Shell() {
  useRulebookSync();
  useMatchOnRead();
  const { pathname } = useLocation();
  const refresh = useRefreshTeamData();
  const fetching = useIsFetching() > 0;
  const nav = routes.filter((r): r is TopBarRoute => r.slot !== undefined);
  const settings = useTeamSettings();
  const fresh = settings.data ? newPagePaths(settings.data.updatedFrom, settings.data.updatedOn, localToday()) : new Set<string>();
  const openAgent = useAppStore((s) => s.openAgent);
  const setIntroOpen = useAppStore((s) => s.setIntroOpen);

  const { guild } = useScope();
  const terms = useTerms();
  useSecretCode();
  usePrefetchTeamData();
  const onLogo = useLogoQuips();
  const me = useMe();
  const chromeRef = useRef<HTMLDivElement>(null);
  // Publish the fixed top bar's height so page title rows can stick right under it.
  useEffect(() => {
    const el = chromeRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--chrome-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A new page starts at the top, the way a new room is described from the door; a link with a section
  // after the # lands on that section; tab changes (search params) keep their place (lib/deep-link).
  useDeepLinks();
  const focusScope = useFocusModeScope();
  const skin = useSkin();
  const Logo = SKIN_ICONS[skin.look.logo];
  const lines = useExtraLines();
  const caps = skin.look.announcer.caps;
  return (
    <div className="flex min-h-screen flex-col bg-background" {...focusScope}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div ref={chromeRef} className="sticky top-0 z-30">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b bg-card px-4 py-2.5">
        <button
          type="button"
          onClick={onLogo}
          title={lines?.logoTitle ?? skin.product}
          className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Logo className="size-4" />
          </span>
          <span className={cn("text-lg font-black", caps && "tracking-[0.18em] uppercase")}>{skin.product}</span>
        </button>
        <nav aria-label="Main" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {nav.map((r, i) => {
            // The Skin names each tab (Party, Crawlers or Org, People) and picks its icon.
            const Icon = SKIN_ICONS[skin.look.icons[r.slot]];
            const label = r.path === "/" ? terms.Party : r.term ? word(r.term, { many: true }) : r.label!;
            const isNew = fresh.has(r.path);
            const active = r.path === "/" ? pathname === "/" : pathname === r.path || pathname.startsWith(`${r.path}/`);
            const link = (
              <NavLink
                to={r.path}
                end={r.path === "/"}
                aria-label={isNew ? `${label}, new features` : label}
                className={cn(
                  "relative inline-flex shrink-0 items-center rounded-md px-2.5 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                  active ? "bg-muted text-foreground shadow-[inset_0_-2px_0_var(--primary)]" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r.path === "/" && guild ? <GuildBadge badge={guild.badge} /> : <Icon aria-hidden="true" className="size-4 shrink-0" />}
                {/* The open page shows its name, and from the wide breakpoint (2xl) every page does. */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "ml-2 whitespace-nowrap",
                    active ? "animate-in fade-in-0 slide-in-from-left-1 duration-300 motion-reduce:animate-none" : "hidden 2xl:inline",
                  )}
                >
                  {label}
                </span>
                {isNew && (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "ml-2 rounded bg-primary px-1 py-px font-mono text-[10px] leading-none font-bold tracking-wider text-primary-foreground uppercase",
                        !active && "hidden 2xl:inline",
                      )}
                    >
                      New
                    </span>
                    {!active && <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-primary 2xl:hidden" />}
                  </>
                )}
              </NavLink>
            );
            // Below the wide breakpoint the other pages grow a pill on hover or focus that slides out OVER
            // its neighbours (absolute, pointer-events-none), so no tab ever moves under the pointer. From it
            // up every page is already named, so there's no pill.
            if (active) return <span key={r.path}>{link}</span>;
            return (
              <span key={r.path} className="group/nav relative inline-flex shrink-0">
                {link}
                <span
                  aria-hidden="true"
                  data-nav-pill
                  className={cn("pointer-events-none absolute top-0 z-20 inline-flex 2xl:hidden h-full max-w-9 items-center overflow-hidden rounded-md border border-transparent px-2.5 text-sm font-medium whitespace-nowrap text-foreground opacity-0 transition-[max-width,opacity,background-color,box-shadow] duration-200 ease-out group-hover/nav:max-w-60 group-hover/nav:border-border group-hover/nav:bg-popover group-hover/nav:opacity-100 group-hover/nav:shadow-md group-focus-within/nav:max-w-60 group-focus-within/nav:border-border group-focus-within/nav:bg-popover group-focus-within/nav:opacity-100 group-focus-within/nav:shadow-md motion-reduce:transition-none", i >= nav.length - 2 ? "right-0 flex-row-reverse" : "left-0")}
                >
                  {r.path === "/" && guild ? <GuildBadge badge={guild.badge} /> : <Icon className="size-4 shrink-0" />}
                  <span className={i >= nav.length - 2 ? "mr-2" : "ml-2"}>{label}</span>
                  {isNew && (
                    <span className="ml-2 rounded bg-primary px-1 py-px font-mono text-[10px] leading-none font-bold tracking-wider text-primary-foreground uppercase">New</span>
                  )}
                </span>
              </span>
            );
          })}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          {me.data?.displayName && (
            <span className="hidden items-center gap-2 border-r pr-3 lg:inline-flex" aria-label={`Signed in as ${me.data.displayName}`}>
              <Avatar name={me.data.displayName} entraId={me.data.id} size="sm" />
              <span className="max-w-40 wrap-anywhere text-sm font-medium">{me.data.displayName}</span>
            </span>
          )}
          <PresentingToggle />
          <FocusModeToggle />
          <Button variant="ghost" size="icon-sm" aria-label="How it works" title="How it works" onClick={() => setIntroOpen(true)}>
            <CircleHelp aria-hidden="true" className="size-4" />
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Refresh" title={fetching ? "Refreshing…" : "Refresh"} onClick={() => refresh()} disabled={fetching}>
            <RefreshCw aria-hidden="true" className={cn("size-4", fetching && "animate-spin")} />
          </Button>
          {/* Without Gestalt the button is an explanation, not a chat: it opens the panel that says Gestalt isn't set up here. */}
          <Button size="sm" variant={GESTALT_SET_UP ? "default" : "outline"} onClick={() => openAgent()}>
            <Bot aria-hidden="true" className="size-4" />
            {GESTALT_SET_UP ? "Ask Gestalt" : "About Gestalt"}
          </Button>
        </div>
      </header>
      <PresentingBanner />
      <FocusModeLayer />
      <div className="bg-background">
        <GuildScopeBar />
      </div>
      </div>
      <main className="relative flex flex-1 flex-col">
        {guild && <GuildBackdrop badge={guild.badge} />}
        <UpdateNotice />
        <SkinNotice />

        {/* A plain CSS fade on page change (cheaper than a JS animation; respects reduced motion). */}
        <div
          key={pathname}
          id="content"
          tabIndex={-1}
          className="relative z-10 flex-1 outline-none animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
        >
          <Outlet />
        </div>
      </main>
      <SiteFooter />
      <AgentPanel />
      <WhatsNew />
      <FunBanners />
      <IntakeWizard />
      <Toaster
        theme={skin.look.scheme}
        toastOptions={{
          classNames: {
            toast: cn("border-l-4 border-l-primary", skin.look.announcer.font === "mono" && "font-mono"),
            title: cn(caps && "uppercase tracking-wide"),
          },
        }}
      />
    </div>
  );
}

/**
 * The app frame, once the company file has loaded, in the Manager's Skin (the registry's start Skin until the
 * company file says otherwise, so the setup screen is in the start Skin). Guilds are worked out once here and shared with every page.
 */
export function AppShell() {
  useSettledSignal();
  useEffect(() => {
    document.title = productName();
  }, []);
  return (
    <SkinFrame>
      <CompanyGate>
        <GuildsProvider>
          <Shell />
        </GuildsProvider>
      </CompanyGate>
    </SkinFrame>
  );
}

export default AppShell;
