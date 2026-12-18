import { PIECE_COLORS } from "@/lib/format";

// Small piece glyphs used as section markers (I, O, T, S, Z, J, L).
const SHAPES: Record<number, string[]> = {
  1: ["1111"], 2: ["11", "11"], 3: ["010", "111"], 4: ["011", "110"],
  5: ["110", "011"], 6: ["100", "111"], 7: ["001", "111"],
};

export function Tetromino({ id, size = 8 }: { id: number; size?: number }) {
  const rows = SHAPES[id] ?? SHAPES[1];
  const w = Math.max(...rows.map((r) => r.length)) * size;
  const h = rows.length * size;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="tetromino">
      {rows.map((row, r) => [...row].map((v, c) => v === "1" ? (
        <rect key={`${r}${c}`} x={c * size} y={r * size} width={size - 1} height={size - 1} rx={1.5} fill={PIECE_COLORS[id]} />
      ) : null))}
    </svg>
  );
}
