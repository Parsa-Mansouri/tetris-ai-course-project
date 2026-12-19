"use client";

import { useEffect, useRef } from "react";
import { PIECE_COLORS } from "@/lib/format";

const COLS = 10;
const ROWS = 20;
const CELL = 36; // drawing pixels per cell (the canvas is scaled by CSS)
const WELL = "#15171f"; // solid deep ink (matches --well)

// Draws one Tetris board. The board is a 20 x 10 array: 0 = empty, 1..7 = piece id.
// Style: flat cells with a 1px inner light edge, quiet grid lines, solid well.
export function BoardCanvas({ board, label, className = "board-canvas" }: { board: number[][] | null; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = WELL;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) { ctx.moveTo(c * CELL + 0.5, 0); ctx.lineTo(c * CELL + 0.5, ROWS * CELL); }
    for (let r = 1; r < ROWS; r++) { ctx.moveTo(0, r * CELL + 0.5); ctx.lineTo(COLS * CELL, r * CELL + 0.5); }
    ctx.stroke();
    if (!board) return;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = board[r]?.[c] ?? 0;
        if (!id) continue;
        const x = c * CELL + 2;
        const y = r * CELL + 2;
        const w = CELL - 3;
        ctx.fillStyle = PIECE_COLORS[id] ?? "#999";
        ctx.fillRect(x, y, w, w);
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, w - 3);
      }
    }
  }, [board]);

  return (
    <canvas
      ref={ref}
      width={COLS * CELL}
      height={ROWS * CELL}
      className={className}
      role="img"
      aria-label={label}
    />
  );
}
