"use client";

import { useState } from "react";
import { PIECE_COLORS } from "@/lib/format";
import type { ExampleBoard as Data } from "@/lib/types";

const CELL = 22;
const COLS = 10;
const ROWS = 20;
type Mode = "holes" | "bumpiness" | "heights";

const COPY: Record<Mode, string> = {
  holes: "A hole is an empty cell with a block somewhere above it. You cannot fill it until the rows above are gone. Holes are the main thing the agent learns to avoid.",
  bumpiness: "Bumpiness is the sum of the height differences between neighbouring columns. A flat surface has low bumpiness and is easy to fill.",
  heights: "Each column has a height. The agent uses the sum of all heights (aggregate height) and the highest column (max height).",
};

// Example board with the three features highlighted. Numbers come from example_board.json.
export function ExampleBoard({ data }: { data: Data }) {
  const [mode, setMode] = useState<Mode>("holes");
  const { board, heights } = data;

  // Find hole cells: empty cells that have a filled cell above them.
  const holeCells: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    let seen = false;
    for (let r = 0; r < ROWS; r++) {
      if (board[r]?.[c]) seen = true;
      else if (seen) holeCells.push([r, c]);
    }
  }
  const top = (c: number) => (ROWS - (heights[c] ?? 0)) * CELL;
  const stepPath = heights
    .map((_, c) => `${c ? "L" : "M"}${c * CELL} ${top(c)}L${(c + 1) * CELL} ${top(c)}`)
    .join("");

  const tiles: { key: Mode; name: string; value: string; sub: string }[] = [
    { key: "holes", name: "Holes", value: String(data.holes), sub: "empty cells under blocks" },
    { key: "bumpiness", name: "Bumpiness", value: String(data.bumpiness), sub: "sum of |height differences|" },
    { key: "heights", name: "Heights", value: String(data.agg_height), sub: `aggregate, max ${data.max_height}` },
  ];
  const strip = 28;

  return (
    <div className="example">
      <div className="screen example-screen">
        <svg viewBox={`0 0 ${COLS * CELL} ${ROWS * CELL + strip}`} role="img"
          aria-label={`Example board with ${data.holes} holes, bumpiness ${data.bumpiness}, aggregate height ${data.agg_height}.`}>
          <rect width={COLS * CELL} height={ROWS * CELL + strip} fill="#0F1230" />
          <g opacity={0.55}>
            {board.map((row, r) => row.map((id, c) => id ? (
              <rect key={`${r}-${c}`} x={c * CELL + 1} y={r * CELL + 1} width={CELL - 2} height={CELL - 2} rx={2}
                fill={PIECE_COLORS[id]} />
            ) : null))}
          </g>

          {mode === "holes" && holeCells.map(([r, c]) => (
            <g key={`h${r}-${c}`}>
              <rect x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3}
                fill="#0F1230" stroke="#FF5C7A" strokeWidth={2} strokeDasharray="3 2" />
              <path d={`M${c * CELL + 7} ${r * CELL + 7}l${CELL - 14} ${CELL - 14}m0 -${CELL - 14}l-${CELL - 14} ${CELL - 14}`}
                stroke="#FF5C7A" strokeWidth={1.6} />
            </g>
          ))}

          {mode === "bumpiness" && (
            <g>
              <path d={stepPath} fill="none" stroke="#F2C94C" strokeWidth={3} strokeLinejoin="round" />
              {heights.slice(0, -1).map((h, c) => (
                <text key={c} x={(c + 1) * CELL} y={ROWS * CELL + 18} textAnchor="middle" fill="#F2C94C"
                  fontSize={11} fontWeight={700}>{Math.abs(h - heights[c + 1])}</text>
              ))}
            </g>
          )}

          {mode === "heights" && (
            <g>
              {heights.map((h, c) => (
                <g key={c}>
                  <rect x={c * CELL + 1} y={top(c)} width={CELL - 2} height={h * CELL} fill="#3FC1D9" opacity={0.28} />
                  <line x1={c * CELL + 1} x2={(c + 1) * CELL - 1} y1={top(c)} y2={top(c)} stroke="#3FC1D9" strokeWidth={3} />
                  <text x={c * CELL + CELL / 2} y={ROWS * CELL + 18} textAnchor="middle" fill="#3FC1D9"
                    fontSize={12} fontWeight={700}>{h}</text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>

      <div className="example-side">
        <div className="tile-row" role="group" aria-label="Choose a feature to highlight">
          {tiles.map((t) => (
            <button key={t.key} type="button" className="feature-tile" aria-pressed={mode === t.key}
              onClick={() => setMode(t.key)}>
              <span className="feature-name">{t.name}</span>
              <span className="feature-value">{t.value}</span>
              <span className="feature-sub">{t.sub}</span>
            </button>
          ))}
        </div>
        <p className="example-copy" aria-live="polite">{COPY[mode]}</p>
      </div>
    </div>
  );
}
