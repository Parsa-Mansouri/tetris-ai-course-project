"use client";

import { useState, type ReactNode } from "react";
import { motion, SPRING, useReducedMotion } from "../ui/motion";
import s from "./methods-toys.module.css";

// Toy: seven made-up boards. Teaching one board changes Q for many boards in method A
// (shared weights) but only one cell in method B (separate table cells). Illustrative, not a result.
type Board = { h: number[]; holes: number };
const BOARDS: Board[] = [
  { h: [2, 2, 3, 2, 2, 2], holes: 0 },
  { h: [3, 2, 4, 3, 2, 3], holes: 0 },
  { h: [4, 2, 5, 2, 4, 3], holes: 1 },
  { h: [3, 3, 3, 3, 3, 3], holes: 1 },
  { h: [5, 3, 6, 2, 5, 4], holes: 2 },
  { h: [4, 5, 6, 5, 4, 5], holes: 2 },
  { h: [7, 5, 7, 4, 7, 3], holes: 4 },
];
const bump = (b: Board) => b.h.slice(1).reduce((t, v, i) => t + Math.abs(v - b.h[i]), 0);
const MAXB = Math.max(...BOARDS.map(bump));
const FEAT = BOARDS.map((b) => [b.holes / 4, bump(b) / MAXB, 1]);
const W0 = [-0.6, -0.4, 1.0];
const dot = (a: number[], b: number[]) => a.reduce((t, x, i) => t + x * b[i], 0);
const Q0 = FEAT.map((f) => dot(W0, f));
const STEP = 0.3; // alpha x difference for one teaching press (toy size)
const TOP = 2.4;
const COLORS = ["var(--p-i)", "var(--p-s)", "var(--p-o)", "var(--p-l)", "var(--p-z)", "var(--p-t)", "var(--p-j)"];

function Mini({ b, k }: { b: Board; k: number }) {
  const c = COLORS[k];
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true">
      {b.h.map((hh, x) => (
        <g key={x}>
          {Array.from({ length: hh }, (_, y) => (
            <rect key={y} x={x * 10 + 0.8} y={58 - (y + 1) * 8} width={8.4} height={7} rx={1.2} fill={c} />
          ))}
        </g>
      ))}
      {/* holes: paper gaps under the surface of the first columns */}
      {Array.from({ length: b.holes }, (_, i) => {
        const x = [2, 4, 1, 3][i % 4];
        return <rect key={i} x={x * 10 + 0.8} y={58 - 2 * 8} width={8.4} height={7} rx={1.2} fill="var(--paper)" />;
      })}
    </svg>
  );
}

function Lane({ title, vals, picked, color }: { title: string; vals: number[]; picked: number | null; color: string }) {
  const reduce = useReducedMotion();
  const moved = vals.filter((v, i) => Math.abs(v - Q0[i]) > 0.01).length;
  return (
    <div className={s.lane}>
      <div className={s.lh}><b>{title}</b><span>{moved} of {vals.length} moved</span></div>
      <div className={s.bars} role="img" aria-label={`${title}: Q for seven boards. ${moved} changed.`}>
        {vals.map((v, i) => (
          <div key={i} className={s.bcol}>
            <motion.div
              className={s.bfill}
              style={{ background: color, opacity: picked === i ? 1 : 0.85 }}
              initial={false}
              animate={{ transform: `scaleY(${Math.max(0.02, Math.min(1, v / TOP))})` }}
              transition={reduce ? { duration: 0 } : SPRING.playful}
            />
            <span className={s.bghost} style={{ bottom: `${(Q0[i] / TOP) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className={s.nums} aria-hidden="true">
        {vals.map((v, i) => <span key={i} data-hot={Math.abs(v - Q0[i]) > 0.01}>{v.toFixed(2)}</span>)}
      </div>
    </div>
  );
}

export function Generalise({ head }: { head: ReactNode }) {
  const [w, setW] = useState(W0);
  const [cells, setCells] = useState(Q0);
  const [picked, setPicked] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const teach = (k: number) => {
    setPicked(k);
    setN((x) => x + 1);
    setW((old) => old.map((wi, i) => wi + STEP * FEAT[k][i]));
    setCells((old) => old.map((c, i) => (i === k ? c + STEP : c)));
  };
  const reset = () => { setW(W0); setCells(Q0); setPicked(null); setN(0); };
  const qa = FEAT.map((f) => dot(w, f));
  return (
    <div className={s.gen}>
      <div className={s.genHead}>{head}</div>
      <div className={s.genPick}>
        <p className={s.cap}>Made-up boards. Tap one to teach it. Ticks mark where bars started.</p>
        <div className={s.boards} role="group" aria-label="Seven example boards">
          {BOARDS.map((b, k) => (
            <button key={k} type="button" className={s.bd} data-on={picked === k} onClick={() => teach(k)}
              aria-label={`Teach board ${k + 1}, ${b.holes} holes, bumpiness ${bump(b)}`}>
              <Mini b={b} k={k} />
            </button>
          ))}
          <div className={s.bdReset}>
            <button type="button" className={s.ghost} onClick={reset} disabled={n === 0}>Reset toy</button>
          </div>
        </div>
      </div>
      <div className={s.genLanes}>
        <Lane title="A: shared weights" vals={qa} picked={picked} color="var(--c-a)" />
        <Lane title="B: one cell per board" vals={cells} picked={picked} color="var(--c-b)" />
      </div>
    </div>
  );
}
