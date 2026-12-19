// Small helpers to show numbers the same way everywhere.
export const num = (x: number | null | undefined, digits = 1): string =>
  x === null || x === undefined || Number.isNaN(x) ? "n/a" : x.toFixed(digits);

export const pm = (m: number | null | undefined, s: number | null | undefined, digits = 1): string =>
  m === null || m === undefined ? "n/a" : `${num(m, digits)} ± ${num(s ?? 0, digits)}`;

// Piece palette from docs/CONTRACTS.md section 7. Index = cell id (0 = empty).
export const PIECE_COLORS = [
  "transparent", "#3FC1D9", "#F2C94C", "#A66CFF", "#4CC38A", "#F2555A", "#4C7BF2", "#F2994A",
] as const;

// Chart colours (darker than the piece palette so they stay readable on paper).
export const SERIES_COLORS = ["oklch(0.46 0.16 255)", "oklch(0.52 0.15 45)", "oklch(0.47 0.11 165)", "oklch(0.45 0.16 330)", "oklch(0.46 0.02 265)"];
export const colorFor = (key: string, i: number): string => {
  if (key.startsWith("A_main")) return SERIES_COLORS[0];
  if (key.startsWith("B_main")) return SERIES_COLORS[1];
  return SERIES_COLORS[i % SERIES_COLORS.length];
};

// Where the site is served from. Needed to fetch files from client code.
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// Board features, computed from a (20 x 10) board. Used for the failure text.
export function boardStats(board: number[][]): { holes: number; maxHeight: number } {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  let holes = 0;
  let maxHeight = 0;
  for (let c = 0; c < cols; c++) {
    let seen = false;
    for (let r = 0; r < rows; r++) {
      if (board[r][c]) {
        if (!seen) maxHeight = Math.max(maxHeight, rows - r);
        seen = true;
      } else if (seen) holes++;
    }
  }
  return { holes, maxHeight };
}
