import { ThemeChip, pct } from "@/components/boss/parts";
import type { BestiaryRow } from "@/lib/boss-engine";

export function DemandTable({ rows, caption, limit = 12 }: { rows: BestiaryRow[]; caption: string; limit?: number }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="py-1 font-medium">Strength</th>
          <th scope="col" className="py-1 text-right font-medium">Points</th>
          <th scope="col" className="py-1 text-right font-medium">Picked in</th>
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, limit).map((r) => (
          <tr key={r.theme} className="border-t">
            <th scope="row" className="py-1 font-medium">
              <ThemeChip theme={r.theme} />
            </th>
            <td className="py-1 text-right font-mono tabular-nums">{pts(r.points)}</td>
            <td className="py-1 text-right font-mono tabular-nums">{pct(r.pickRate)} of rooms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

