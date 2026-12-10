import {
  Anchor,
  Axe,
  Bird,
  Bomb,
  Brain,
  Briefcase,
  Building2,
  Castle,
  Compass,
  Crown,
  Diamond,
  Feather,
  Flag,
  Flame,
  FlaskConical,
  Gem,
  Ghost,
  Globe,
  Hammer,
  Handshake,
  Heart,
  Key,
  Leaf,
  Lightbulb,
  Map as MapIcon,
  Moon,
  Mountain,
  Network,
  Rocket,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Swords,
  Target,
  Trophy,
  WandSparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { ImageUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BADGE_ACCEPT, BadgeImageError, readPhoto } from "@/lib/badge-image";
import { useBadgePhoto } from "@/hooks/use-guilds";
import { parseBadge, type Guild } from "@/lib/guilds";
import { BADGE_KEYS, badgeLabel, fill, type BadgeKey } from "@/lib/skin";
import { useSkin } from "@/components/strengths/skin-frame";

// The icon of each badge a manager can pick for a guild. Keys are stored in guilds.json. The picker's list and
// names (BADGE_KEYS, and the fixed names or the Skin's own, badgeLabel) are in skin.ts, so readSkin sees them too.
const ICONS: Record<BadgeKey, LucideIcon> = {
  flag: Flag,
  shield: Shield,
  swords: Swords,
  axe: Axe,
  hammer: Hammer,
  crown: Crown,
  castle: Castle,
  skull: Skull,
  ghost: Ghost,
  bomb: Bomb,
  flame: Flame,
  zap: Zap,
  wand: WandSparkles,
  sparkles: Sparkles,
  gem: Gem,
  diamond: Diamond,
  key: Key,
  trophy: Trophy,
  star: Star,
  target: Target,
  rocket: Rocket,
  compass: Compass,
  map: MapIcon,
  mountain: Mountain,
  anchor: Anchor,
  globe: Globe,
  sun: Sun,
  moon: Moon,
  snowflake: Snowflake,
  leaf: Leaf,
  feather: Feather,
  bird: Bird,
  heart: Heart,
  handshake: Handshake,
  brain: Brain,
  lightbulb: Lightbulb,
  flask: FlaskConical,
  briefcase: Briefcase,
  building: Building2,
  network: Network,
};

/** The icon of a saved badge id; the banner for one the picker doesn't offer. */
const iconFor = (key: string): LucideIcon => (Object.hasOwn(ICONS, key) ? ICONS[key as BadgeKey] : Flag);

/** The image to show for a badge: a preview, a saved photo, or null for an icon/text badge. */
function useBadgeImage(badge: string): { parsed: ReturnType<typeof parseBadge>; src: string | null } {
  const parsed = parseBadge(badge);
  const photo = useBadgePhoto(parsed.kind === "file" ? parsed.value : undefined);
  const src = parsed.kind === "img" ? parsed.value : parsed.kind === "file" ? (photo.data ?? null) : null;
  return { parsed, src };
}

const SIZES = {
  sm: { box: "size-5 text-[0.7rem]", icon: "size-3" },
  md: { box: "size-8 text-sm", icon: "size-4" },
  lg: { box: "size-11 text-xl", icon: "size-6" },
} as const;

/** A guild's badge: a picked icon or a custom emoji/short text, in an amber medallion. */
export function GuildBadge({ badge, size = "sm", className }: { badge: string; size?: keyof typeof SIZES; className?: string }) {
  const { parsed, src } = useBadgeImage(badge);
  const s = SIZES[size];
  const Icon = parsed.kind === "icon" || (parsed.kind === "file" && !src) ? iconFor(parsed.value) : null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/60 bg-primary/15 leading-none text-primary",
        s.box,
        className,
      )}
    >
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : Icon ? (
        <Icon className={cn(s.icon, parsed.kind === "file" && "opacity-40")} />
      ) : (
        <span className="font-semibold">{parsed.value}</span>
      )}
    </span>
  );
}

/** The open guild's badge, very large and faded, behind the page content. */
export function GuildBackdrop({ badge }: { badge: string }) {
  const { parsed, src } = useBadgeImage(badge);
  if (parsed.kind === "file" && !src) return null;
  const Icon = parsed.kind === "icon" ? iconFor(parsed.value) : null;
  return (
    <div
      aria-hidden="true"
      data-testid="guild-backdrop"
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-end overflow-hidden mix-blend-screen"
      data-pdf-exclude
    >
      <div className="mr-[-6vmin] flex size-[78vmin] items-center justify-center">
        {src ? (
          <img
            src={src}
            alt=""
            className="size-full rounded-full object-cover opacity-[0.09] grayscale-[30%] [mask-image:radial-gradient(circle,black_40%,transparent_71%)]"
          />
        ) : Icon ? (
          <Icon className="size-full text-primary opacity-[0.07]" strokeWidth={1.25} />
        ) : (
          <span className="text-[40vmin] leading-none font-black text-primary opacity-[0.06]">{parsed.value}</span>
        )}
      </div>
    </div>
  );
}

/** Badge name and medallion, for chips and lists. */
export function GuildLabel({ guild, size = "sm" }: { guild: Guild; size?: keyof typeof SIZES }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <GuildBadge badge={guild.badge} size={size} />
      <span className="min-w-0 wrap-anywhere">{guild.name}</span>
    </span>
  );
}

/** Pick one of the icons, or upload a photo (cropped to a circle). */
export function BadgePicker({ value, onChange, idPrefix = "badge" }: { value: string; onChange: (badge: string) => void; idPrefix?: string }) {
  const { parsed } = useBadgeImage(value);
  const { badges } = useSkin().labels;
  const isPhoto = parsed.kind === "img" || parsed.kind === "file";
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      onChange(`img:${await readPhoto(file)}`);
    } catch (err) {
      setError(err instanceof BadgeImageError ? err.message : "Couldn't use that image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Badge</legend>
      <div role="radiogroup" aria-label="Badge icon" className="grid max-h-40 grid-cols-8 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-10">
        {BADGE_KEYS.map((key) => {
          const on = parsed.kind === "icon" && parsed.value === key;
          const label = badgeLabel(key, badges);
          const Icon = ICONS[key];
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={label}
              title={label}
              onClick={() => onChange(`icon:${key}`)}
              className={cn(
                "flex aspect-square items-center justify-center rounded-md border border-transparent text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                on && "border-primary bg-primary/15 text-primary",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          id={`${idPrefix}-photo`}
          type="file"
          accept={BADGE_ACCEPT}
          className="sr-only"
          onChange={(e) => void onFile(e)}
          aria-label="Upload a badge photo"
        />
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
          <ImageUp aria-hidden="true" className="size-4" />
          {busy ? "Reading…" : isPhoto ? "Replace photo" : "Upload a photo"}
        </Button>
        {isPhoto && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange("icon:flag")}>
            <X aria-hidden="true" className="size-4" />
            Remove photo
          </Button>
        )}
        <span className="ml-auto inline-flex items-center gap-2 text-xs text-muted-foreground">
          Preview
          <GuildBadge badge={value} size="lg" />
        </span>
      </div>
      <p className="text-xs text-muted-foreground" role={error ? "alert" : undefined}>
        {error ?? fill("PNG, JPEG, WebP or GIF up to 2 MB. Shown in a circle and saved to your OneDrive when you save the {guild}.")}
      </p>
    </fieldset>
  );
}
