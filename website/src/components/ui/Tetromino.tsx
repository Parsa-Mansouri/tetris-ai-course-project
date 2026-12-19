import { PIECE_COLORS } from "@/lib/format";

// Tiny tetromino glyph in SVG. kind 1..7 = I O T S Z J L (same ids and colours as the board).
// <Tetromino kind={3} size={18} />  Decorative by default (aria-hidden).
const SHAPES: Record<number, [number, number][]> = {
  1: [[0, 0], [1, 0], [2, 0], [3, 0]],
  2: [[0, 0], [1, 0], [0, 1], [1, 1]],
  3: [[1, 0], [0, 1], [1, 1], [2, 1]],
  4: [[1, 0], [2, 0], [0, 1], [1, 1]],
  5: [[0, 0], [1, 0], [1, 1], [2, 1]],
  6: [[0, 0], [0, 1], [1, 1], [2, 1]],
  7: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
export function Tetromino({ kind, size = 18, className }: { kind: number; size?: number; className?: string }) {
  const k = ((kind - 1) % 7 + 7) % 7 + 1;
  const cells = SHAPES[k];
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  const u = size / 3;
  return (
    <svg className={className} width={w * u} height={h * u} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" shapeRendering="crispEdges">
      {cells.map(([x, y]) => <rect key={`${x}${y}`} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.12} fill={PIECE_COLORS[k]} />)}
    </svg>
  );
}
