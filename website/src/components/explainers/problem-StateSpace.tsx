"use client";

import { useMemo, useState } from "react";
import { PIECE_COLORS } from "@/lib/format";
import { motion, useReducedMotion, AnimatedNumber } from "../ui/motion";
import s from "./problem.module.css";

// 2^200, written out (exact). Pure maths, not a result.
const DIGITS = "1606938044258990275541962092341162602522202993782792835301376";
const GROUPED = DIGITS.replace(/\B(?=(\d{3})+(?!\d))/g, ",").split(",");
const READS = ["height sum", "max height", "holes", "bumpiness", "lines", "topout", "bias"];
const COLS = 10;
const ROWS = 20;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeBoard(seed: number): number[] {
  const r = rng(seed);
  return Array.from({ length: COLS * ROWS }, () => (r() < 0.42 ? 1 + Math.floor(r() * 7) : 0));
}

export function StateSpace() {
  const [seed, setSeed] = useState(11);
  const [seen, setSeen] = useState(1);
  const board = useMemo(() => makeBoard(seed), [seed]);
  const reduce = useReducedMotion();

  return (
    <div className={`${s.viz} ${s.state}`}>
      <p className={s.big}>2<sup>200</sup><small>boards</small></p>
      <p className={s.digits} aria-hidden="true">
        {GROUPED.map((g, i) => <span key={i}>{i ? <>,<wbr /></> : null}{g}</span>)}
      </p>
      <svg className={s.board} viewBox={`0 0 ${COLS * 10} ${ROWS * 10}`} role="img" aria-label="A random board, one of 2 to the power 200">
        <rect width={COLS * 10} height={ROWS * 10} fill="#15171f" />
        <motion.g key={seed} initial={reduce ? false : { opacity: 0.2 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
          {board.map((id, i) => id ? (
            <rect key={i} x={(i % COLS) * 10 + 0.8} y={Math.floor(i / COLS) * 10 + 0.8} width={8.4} height={8.4} rx={1.2} fill={PIECE_COLORS[id]} />
          ) : null)}
        </motion.g>
      </svg>
      <div className={s.seenBox}>
        <p className={s.seen}>boards seen<b><AnimatedNumber value={seen} /></b></p>
        <button type="button" className={s.btn} onClick={() => { setSeed((x) => x * 7 + 13); setSeen((n) => n + 1); }}>
          Deal a board
        </button>
      </div>
      <div className={s.readsBox}>
        <p className={s.readsHead}>The agent reads 7 numbers:</p>
        <ul className={s.reads}>{READS.map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
      <p className={`${s.cap} ${s.stateCap}`}>Every board is one of 2<sup>200</sup>. The agent never meets most of them, so it learns from a few numbers.</p>
    </div>
  );
}
