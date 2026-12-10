import { cn } from "@/lib/utils";
import { DOMAIN_HEX, DOMAIN_STYLE, bandOf, cellClass, initials, type Domain } from "@/lib/roster";
import { useAvatarPhoto } from "@/hooks/use-directory";
import { STATUS_DOT, STATUS_LABEL, STATUS_TONE, type PlanStatus } from "@/lib/development";

export function DomainDot({ domain, className }: { domain: Domain; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2.5 shrink-0 rounded-full", DOMAIN_STYLE[domain].dot, className)}
    />
  );
}

export function DomainBadge({ domain }: { domain: Domain }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        DOMAIN_STYLE[domain].soft,
      )}
    >
      <DomainDot domain={domain} />
      {domain}
    </span>
  );
}

export function RankChip({ rank, domain, className }: { rank: number; domain: Domain; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md text-xs tabular-nums",
        cellClass(bandOf(rank), domain),
        className,
      )}
    >
      <span className="sr-only">Rank </span>
      {rank}
    </span>
  );
}

const AVATAR_SIZE = { sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-14 text-base" } as const;

/**
 * Decorative avatar (the name is always shown next to it): the person's
 * Entra ID profile photo when they have one, otherwise their initials on
 * their dominant-domain color. Pass `entraId` for a person loaded from Entra
 * ID; a Crawler needs only their name (a linked one is found on the roster).
 */
export function Avatar({
  name,
  entraId,
  active,
  size = "md",
  domain,
  className,
}: {
  name: string;
  /** The person's Entra ID, when the screen holds one: their photo is asked for by it and no name is searched. */
  entraId?: string;
  active?: boolean;
  size?: keyof typeof AVATAR_SIZE;
  domain?: Domain;
  className?: string;
}) {
  const photo = useAvatarPhoto(name, entraId);
  if (photo)
    return (
      <img
        src={photo}
        alt=""
        aria-hidden="true"
        className={cn("shrink-0 rounded-full object-cover", AVATAR_SIZE[size], className)}
      />
    );
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        AVATAR_SIZE[size],
        domain ? "text-white" : active ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
        className,
      )}
      style={domain ? { background: DOMAIN_HEX[domain].strong } : undefined}
    >
      {initials(name)}
    </span>
  );
}

export function StatusBadge({ status }: { status: PlanStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        STATUS_TONE[status],
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-100">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-red-600" />
      Overdue
    </span>
  );
}

