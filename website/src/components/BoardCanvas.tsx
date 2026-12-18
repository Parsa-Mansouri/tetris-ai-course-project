"use client";

import { useEffect, useRef } from "react";
import { PIECE_COLORS } from "@/lib/format";

const COLS = 10;
const ROWS = 20;
const CELL = 36; // drawing pixels per cell (the canvas is scaled by CSS)

// Draws one Tetris board. The board is a 20 x 10 array: 0 = empty, 1..7 = piece id.
export function BoardCanvas({ board, label }: { board: number[][] | null; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // background
    ctx.fillStyle = "#0F1230";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // faint grid
    ctx.strokeStyle = "rgba(160, 175, 255, 0.07)";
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
        const x = c * CELL;
        const y = r * CELL;
        ctx.fillStyle = PIECE_COLORS[id] ?? "#999";
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        // arcade bevel: light top-left edge, dark bottom-right edge
        ctx.fillStyle = "rgba(255,255,255,0.38)";
        ctx.fillRect(x + 1, y + 1, CELL - 2, 4);
        ctx.fillRect(x + 1, y + 1, 4, CELL - 2);
        ctx.fillStyle = "rgba(10,12,40,0.30)";
        ctx.fillRect(x + 1, y + CELL - 5, CELL - 2, 4);
        ctx.fillRect(x + CELL - 5, y + 1, 4, CELL - 2);
      }
    }
  }, [board]);

  return (
    <canvas
      ref={ref}
      width={COLS * CELL}
      height={ROWS * CELL}
      className="board-canvas"
      role="img"
      aria-label={label}
    />
  );
}
