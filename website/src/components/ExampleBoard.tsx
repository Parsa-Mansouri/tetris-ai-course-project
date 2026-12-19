"use client";

import { useState } from "react";
import { PIECE_COLORS } from "@/lib/format";
import type { ExampleBoard as Data } from "@/lib/types";
import { Toggle } from "./ui/Toggle";
import { AnimatedNumber, motion, useReducedMotion } from "./ui/motion";
import s from "./ExampleBoard.module.css";

const CELL = 22;
const COLS = 10;
const ROWS = 20;
type Key = "holes" | "bump" | "height";

// Example board with three switchable overlays. Numbers come from example_board.json.
export function ExampleBoard({ data }: { data: Data }) {
  const reduce = useReducedMotion();
  const [on, setOn] = useState<Record<Key, boolean>>({ holes: true, bump: false, height: false });
  const { board, heights } = data;
  const nHoles = Array.isArray(data.holes) ? data.holes.length : data.holes;
  const set = (k: Key) => (v: boolean) => setOn((o) => ({ ...o, [k]: v }));

  const holeCells: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    let seen = false;
    for (let r = 0; r < ROWS; r++) {
      if (board[r]?.[c]) seen = true;
      else if (seen) holeCells.push([r, c]);
    }
  }
  const top = (c: number) => (ROWS - (heights[c] ?? 0)) * CELL;
  const stepPath = heights.map((_, c) => `${c ? "L" : "M"}${c * CELL} ${top(c)}L${(c + 1) * CELL} ${top(c)}`).join("");
  const strip = 22;
  const H = PIECE_COLORS[5], B = PIECE_COLORS[2], G = PIECE_COLORS[1];
  const fade = (v: boolean, delay = 0) => ({
    initial: false as const,
    animate: { opacity: v ? 1 : 0 },
    transition: reduce ? { duration: 0 } : { duration: 0.25, delay: v ? delay : 0 },
  });

  const rows: { k: Key; name: string; value: number; color: string; hint: string }[] = [
    { k: "holes", name: "Holes", value: nHoles, color: H, hint: "Empty, but buried under a block." },
    { k: "bump", name: "Bumpiness", value: data.bumpiness, color: B, hint: "Height jumps between neighbours." },
    { k: "height", name: "Height", value: data.agg_height, color: G, hint: `Column heights added up. Tallest: ${data.max_height}.` },
  ];

  return (
    <div className={s.root}>
      <div className={s.screen}>
        <svg viewBox={`0 0 ${COLS * CELL} ${ROWS * CELL + strip}`} role="img"
          aria-label={`Example board with ${nHoles} holes, bumpiness ${data.bumpiness}, height sum ${data.agg_height}.`}>
          <rect width={COLS * CELL} height={ROWS * CELL + strip} fill="#15171f" />
          <g opacity={0.5}>
            {board.map((row, r) => row.map((id, c) => id ? (
              <rect key={`${r}-${c}`} x={c * CELL + 1} y={r * CELL + 1} width={CELL - 2} height={CELL - 2} rx={2} fill={PIECE_COLORS[id]} />
            ) : null))}
          </g>

          {holeCells.map(([r, c], i) => (
            <motion.g key={`h${r}-${c}`} style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }} initial={false}
              animate={{ opacity: on.holes ? 1 : 0, transform: on.holes ? "scale(1)" : "scale(0.4)" }}
              transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.35, delay: on.holes ? i * 0.025 : 0 }}>
              <rect x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill="#15171f" stroke={H} strokeWidth={2} strokeDasharray="3 2" />
              <path d={`M${c * CELL + 7} ${r * CELL + 7}l${CELL - 14} ${CELL - 14}m0 -${CELL - 14}l-${CELL - 14} ${CELL - 14}`} stroke={H} strokeWidth={1.6} />
            </motion.g>
          ))}

          <motion.g {...fade(on.bump)}>
            <motion.path d={stepPath} fill="none" stroke={B} strokeWidth={3} strokeLinejoin="round" initial={false}
              animate={{ pathLength: on.bump ? 1 : 0 }} transition={reduce ? { duration: 0 } : { duration: 0.7, ease: [0.23, 1, 0.32, 1] }} />
            {heights.slice(0, -1).map((h, c) => (
              <text key={c} x={(c + 1) * CELL} y={ROWS * CELL + 16} textAnchor="middle" fill={B} fontSize={11} fontWeight={700}>{Math.abs(h - heights[c + 1])}</text>
            ))}
          </motion.g>

          {heights.map((h, c) => (
            <g key={c}>
              <motion.g style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }} initial={false}
                animate={{ opacity: on.height ? 1 : 0, transform: on.height ? "scaleY(1)" : "scaleY(0)" }}
                transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.5, bounce: 0.15, delay: on.height ? c * 0.04 : 0 }}>
                <rect x={c * CELL + 1} y={top(c)} width={CELL - 2} height={h * CELL} fill={G} opacity={0.28} />
                <rect x={c * CELL + 1} y={top(c) - 1.5} width={CELL - 2} height={3} fill={G} />
              </motion.g>
              <motion.text x={c * CELL + CELL / 2} y={ROWS * CELL + 16} textAnchor="middle" fill={G} fontSize={12} fontWeight={700}
                {...fade(on.height, c * 0.04)}>{h}</motion.text>
            </g>
          ))}
        </svg>
      </div>

      <ul className={s.list}>
        {rows.map((r) => (
          <li key={r.k} className={s.item}>
            <Toggle label={r.name} checked={on[r.k]} onChange={set(r.k)} />
            <span className={s.val} style={{ color: "var(--ink)" }}>
              <span className={s.sw} style={{ background: r.color }} aria-hidden="true" />
              <AnimatedNumber value={r.value} />
            </span>
            <p className={s.hint}>{r.hint}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
