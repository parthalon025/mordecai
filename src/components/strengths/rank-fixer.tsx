import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { THEME_DOMAIN } from "@/lib/roster";
import type { RankSlots } from "@/lib/crawler-intake";

const THEMES = Object.keys(THEME_DOMAIN).sort();
export const FIX_LENGTHS = [5, 10, 34] as const;

function Slot({ id, rank, value, used, onPick }: { id: string; rank: number; value: string; used: Set<string>; onPick: (v: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md border bg-card px-2 py-1 ${isDragging ? "z-10 shadow-md" : ""}`}
    >
      <button type="button" className="cursor-grab touch-none text-muted-foreground" aria-label={`Move rank ${rank}`} {...attributes} {...listeners}>
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      <span className="w-6 text-right text-sm font-semibold tabular-nums">{rank}</span>
      <NativeSelect size="sm" aria-label={`Rank ${rank}`} value={value} onChange={(e) => onPick(e.target.value)}>
        <NativeSelectOption value="">Choose a theme</NativeSelectOption>
        {THEMES.filter((t) => t === value || !used.has(t)).map((t) => (
          <NativeSelectOption key={t} value={t}>
            {t}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </li>
  );
}

/** Place or reorder themes by hand: drag a row, or pick the theme for each rank. */
export function RankFixer({ slots, onChange }: { slots: RankSlots; onChange: (s: RankSlots) => void }) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = slots.map((s, i) => s || `empty-${i}`);
  const used = new Set(slots.filter(Boolean));
  const placed = used.size;

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    onChange(arrayMove(slots, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  }
  function resize(n: number) {
    onChange(n <= slots.length ? slots.slice(0, n) : [...slots, ...Array.from({ length: n - slots.length }, () => "")]);
  }

  return (
    <div className="space-y-2" role="group" aria-label="Rank order">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium" role="status">
          {placed} of {slots.length} placed
        </span>
        <ToggleGroup type="single" size="sm" variant="outline" value={String(slots.length)} onValueChange={(v) => v && resize(Number(v))} aria-label="Report length">
          {FIX_LENGTHS.map((n) => (
            <ToggleGroupItem key={n} value={String(n)}>
              {n === 34 ? "All 34" : `Top ${n}`}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {slots.map((s, i) => (
              <Slot key={ids[i]} id={ids[i]!} rank={i + 1} value={s} used={used} onPick={(v) => onChange(slots.map((x, j) => (j === i ? v : x)))} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}
