import { useTerms } from "@/hooks/use-guilds";
import { useId, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DOMAINS, DOMAIN_HEX, DOMAIN_THEMES, type Domain, type Person } from "@/lib/roster";
import { labelWord, midWord, word } from "@/lib/skin";
import { useSettledHold } from "@/lib/settled";

// Radial view of all 34 themes, grouped into the four domain arcs. Colors are
// literal attributes (not CSS classes) so the SVG renders the same inside an
// exported PDF, where stylesheet classes do not reach serialized SVG.

const SIZE = 640;
const C = SIZE / 2;
const R0 = 86; // inner radius (bars start here)
const RMAX = 192; // outer radius of the longest bar
const RLABEL = 200;
const SLOTS = 34 + DOMAINS.length; // one empty slot between domains
const STEP = (Math.PI * 2) / SLOTS;
const START = -Math.PI / 2 + STEP / 2;
const FONT = "Segoe UI, ui-sans-serif, system-ui, sans-serif";

const INK = "#fafafa"; // zinc-50
const INK_MUTED = "#a1a1aa"; // zinc-400
const TRACK = "#27272a"; // zinc-800
const HUB = "#18181b"; // zinc-900

interface Spoke {
  theme: string;
  domain: Domain;
  angle: number;
}

const SPOKES: Spoke[] = (() => {
  const out: Spoke[] = [];
  let slot = 0;
  for (const d of DOMAINS) {
    for (const t of DOMAIN_THEMES[d]) {
      out.push({ theme: t, domain: d, angle: START + slot * STEP });
      slot += 1;
    }
    slot += 1;
  }
  return out;
})();

const ARCS = DOMAINS.map((d) => {
  const spokes = SPOKES.filter((s) => s.domain === d);
  return { domain: d, from: spokes[0]!.angle - STEP * 0.4, to: spokes[spokes.length - 1]!.angle + STEP * 0.4 };
});

const pt = (r: number, a: number) => ({ x: C + r * Math.cos(a), y: C + r * Math.sin(a) });

function arcPath(r: number, from: number, to: number) {
  const a = pt(r, from);
  const b = pt(r, to);
  const large = to - from > Math.PI ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

function Label({ spoke, active, text }: { spoke: Spoke; active: boolean; text: string }) {
  const deg = (spoke.angle * 180) / Math.PI;
  const right = Math.cos(spoke.angle) >= 0;
  const p = pt(RLABEL, spoke.angle);
  return (
    <text
      x={p.x}
      y={p.y}
      dy="0.35em"
      textAnchor={right ? "start" : "end"}
      transform={`rotate(${right ? deg : deg + 180} ${p.x} ${p.y})`}
      fill={active ? INK : INK_MUTED}
      fontSize={active ? 13 : 11.5}
      fontWeight={active ? 700 : 400}
      fontFamily={FONT}
    >
      {text}
    </text>
  );
}

interface Segment {
  length: number; // 0..1 of the bar's full length
  opacity: number;
}

function Bar({ spoke, segments, index }: { spoke: Spoke; segments: Segment[]; index: number }) {
  const reduce = useReducedMotion();
  const color = DOMAIN_HEX[spoke.domain].bright;
  // The grow-in rewrites the bar's x2/y2 every frame, which the settled signal can't see (it only watches CSS
  // animations). Hold it until the bar lands: a PDF export started mid-grow fails with "capture target changed".
  const [grown, setGrown] = useState(false);
  useSettledHold(!reduce && !grown && segments.some((s) => s.length > 0));
  let start = R0;
  return (
    <g>
      <line
        x1={pt(R0, spoke.angle).x}
        y1={pt(R0, spoke.angle).y}
        x2={pt(RMAX, spoke.angle).x}
        y2={pt(RMAX, spoke.angle).y}
        stroke={TRACK}
        strokeWidth={9}
        strokeLinecap="round"
      />
      {segments.map((s, i) => {
        if (s.length <= 0) return null;
        const end = start + s.length * (RMAX - R0);
        const a = pt(start, spoke.angle);
        const b = pt(end, spoke.angle);
        start = end;
        return (
          <motion.line
            key={i}
            x1={a.x}
            y1={a.y}
            initial={reduce ? false : { x2: a.x, y2: a.y }}
            animate={{ x2: b.x, y2: b.y }}
            transition={{ duration: 0.6, delay: 0.15 + index * 0.012, ease: "easeOut" }}
            onAnimationComplete={() => setGrown(true)}
            stroke={color}
            strokeOpacity={s.opacity}
            strokeWidth={9}
            strokeLinecap={i === segments.length - 1 || segments[i + 1]!.length <= 0 ? "round" : "butt"}
          />
        );
      })}
    </g>
  );
}

function Frame({
  title,
  desc,
  children,
  center,
}: {
  title: string;
  desc: string;
  children: ReactNode;
  center: ReactNode;
}) {
  const id = useId();
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-labelledby={`${id}-t ${id}-d`}
      className="h-auto w-full"
      fontFamily={FONT}
    >
      <title id={`${id}-t`}>{title}</title>
      <desc id={`${id}-d`}>{desc}</desc>
      {ARCS.map((a) => (
        <path
          key={a.domain}
          d={arcPath(R0 - 14, a.from, a.to)}
          stroke={DOMAIN_HEX[a.domain].bright}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      {children}
      <circle cx={C} cy={C} r={R0 - 24} fill={HUB} />
      {center}
    </svg>
  );
}

/** Team view: each bar counts the people with that theme in their top 5 (solid) and 6–10 (lighter). */
export function TeamWheel({ people }: { people: Person[] }) {
  const { Party } = useTerms();
  const n = Math.max(1, people.length);
  const counts = new Map(
    SPOKES.map((s) => {
      let top5 = 0;
      let top10 = 0;
      for (const p of people) {
        const r = p.themes.find((t) => t.theme === s.theme)?.rank;
        if (r !== undefined && r <= 5) top5 += 1;
        else if (r !== undefined && r <= 10) top10 += 1;
      }
      return [s.theme, { top5, top10 }] as const;
    }),
  );
  const present = SPOKES.filter((s) => {
    const c = counts.get(s.theme)!;
    return c.top5 + c.top10 > 0;
  });
  const desc = present.length
    ? `Themes in someone's top 10: ${present
        .map((s) => {
          const c = counts.get(s.theme)!;
          return `${s.theme} (${c.top5} in ${midWord("top5")}, ${c.top10} in 6–10)`;
        })
        .join("; ")}.`
    : "No themes ranked yet.";

  return (
    <Frame
      title={`${Party} strengths wheel`}
      desc={desc}
      center={
        <>
          <text x={C} y={C + 4} textAnchor="middle" fill={INK} fontSize={44} fontWeight={800}>
            {people.length}
          </text>
          <text x={C} y={C + 26} textAnchor="middle" fill={INK_MUTED} fontSize={12}>
            {word("crawler", { many: people.length !== 1, lower: true })}
          </text>
        </>
      }
    >
      {SPOKES.map((s, i) => {
        const c = counts.get(s.theme)!;
        return (
          <g key={s.theme}>
            <Bar
              spoke={s}
              index={i}
              segments={[
                { length: c.top5 / n, opacity: 1 },
                { length: c.top10 / n, opacity: 0.45 },
              ]}
            />
            <Label spoke={s} active={c.top5 + c.top10 > 0} text={s.theme} />
          </g>
        );
      })}
    </Frame>
  );
}

/** Individual view: bar length follows rank (No. 1 is the longest bar). */
export function PersonWheel({ person }: { person: Person }) {
  const ranks = new Map(person.themes.map((t) => [t.theme, t.rank]));
  const top = person.themes[0];
  const opacityFor = (r: number) => (r <= 5 ? 1 : r <= 10 ? 0.6 : r <= 24 ? 0.3 : 0.16);
  const desc = person.themes.length
    ? `Themes by rank: ${person.themes.map((t) => `${t.rank} ${t.theme}`).join(", ")}.`
    : "No themes ranked.";

  return (
    <Frame
      title={`${person.name}'s strengths fingerprint`}
      desc={desc}
      center={
        top ? (
          <>
            <text x={C} y={C - 10} textAnchor="middle" fill={INK_MUTED} fontSize={12}>
              No. 1
            </text>
            <text
              x={C}
              y={C + 14}
              textAnchor="middle"
              fill={DOMAIN_HEX[top.domain].bright}
              fontSize={top.theme.length > 11 ? 14 : 18}
              fontWeight={800}
            >
              {top.theme}
            </text>
          </>
        ) : null
      }
    >
      {SPOKES.map((s, i) => {
        const r = ranks.get(s.theme);
        return (
          <g key={s.theme}>
            <Bar
              spoke={s}
              index={i}
              segments={[{ length: r ? (35 - r) / 34 : 0, opacity: r ? opacityFor(r) : 0 }]}
            />
            <Label spoke={s} active={r !== undefined && r <= 10} text={r !== undefined && r <= 10 ? `${r} · ${s.theme}` : s.theme} />
          </g>
        );
      })}
    </Frame>
  );
}

export function WheelLegend({ mode }: { mode: "team" | "person" }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-300" aria-label="Legend">
      {DOMAINS.map((d) => (
        <li key={d} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: DOMAIN_HEX[d].bright }} />
          {d}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-flex h-2 w-6 overflow-hidden rounded-full">
          <span className="h-full w-1/2 bg-zinc-100" />
          <span className="h-full w-1/2 bg-zinc-100/45" />
        </span>
        {mode === "team" ? `${labelWord("top5")} · 6–10` : "Longer bar = higher rank"}
      </li>
    </ul>
  );
}
