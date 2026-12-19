"use client";

import { useState, type ReactNode } from "react";
import { Slider } from "../ui/Slider";
import { Toggle } from "../ui/Toggle";
import { motion, SPRING, useReducedMotion } from "../ui/motion";
import s from "./methods-toys.module.css";

const sg = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(3);

function Div({ label, value, range, color }: { label: ReactNode; value: number; range: number; color: string }) {
  const reduce = useReducedMotion();
  const ratio = Math.min(1, Math.abs(value) / range);
  return (
    <div className={s.dvr}>
      <span className={s.dvl}>{label}</span>
      <span className={s.dvv}>{sg(value)}</span>
      <div className={s.dvt} aria-hidden="true">
        <motion.span
          style={{ left: value >= 0 ? "50%" : "0%", background: color, transformOrigin: value >= 0 ? "0 50%" : "100% 50%" }}
          initial={false}
          animate={{ transform: `scaleX(${ratio})` }}
          transition={reduce ? { duration: 0 } : SPRING.snappy}
        />
      </div>
    </div>
  );
}

// Reward shaping toy. c_h, c_b and gamma come from summary.json. The starting boards are the
// hand-worked example in docs/EXPLAIN.md (an example, not a result).
export function Shaping({ ch, cb, gamma, eq }: { ch: number; cb: number; gamma: number; eq: ReactNode }) {
  const [h0, setH0] = useState(4), [b0, setB0] = useState(10);
  const [h1, setH1] = useState(5), [b1, setB1] = useState(8);
  const [term, setTerm] = useState(false);
  const phi = (h: number, b: number) => -ch * h - cb * b;
  const p0 = phi(h0, b0);
  const p1 = term ? 0 : phi(h1, b1);
  const F = gamma * p1 - p0;
  const range = Math.max(0.8, ch * 10 + cb * 30);
  const word = F > 0.0005 ? "Bonus" : F < -0.0005 ? "Small penalty" : "Neutral";
  const why = term ? "Game over: the potential is 0, so the old penalty is paid back." : F > 0.0005 ? "The board got better." : F < -0.0005 ? "The board got worse." : "Nothing changed.";
  return (
    <div className={s.toy}>
      {eq}
      <p className={s.cap}>Drag the boards (starts at an example)</p>
      <div className={s.sliders}>
        <div className={s.group}>
          <p className={s.gh}>Before: s</p>
          <Slider label="Holes" value={h0} onChange={setH0} min={0} max={10} step={1} format={(v) => String(v)} />
          <Slider label="Bumpiness" value={b0} onChange={setB0} min={0} max={30} step={1} format={(v) => String(v)} />
        </div>
        <div className={s.group} style={{ opacity: term ? 0.35 : 1, transition: "opacity var(--dur-2)" }}>
          <p className={s.gh}>After: s′</p>
          <Slider label="Holes" value={h1} onChange={setH1} min={0} max={10} step={1} format={(v) => String(v)} />
          <Slider label="Bumpiness" value={b1} onChange={setB1} min={0} max={30} step={1} format={(v) => String(v)} />
        </div>
      </div>
      <Toggle label="s′ is game over" checked={term} onChange={setTerm} />
      <div className={s.dv}>
        <Div label={"Φ(s)"} value={p0} range={range} color="var(--c-e)" />
        <Div label={`γ Φ(s′)`} value={gamma * p1} range={range} color="var(--c-e)" />
        <Div label="F = γΦ(s′) − Φ(s)" value={F} range={range} color={F >= 0 ? "var(--c-c)" : "var(--c-b)"} />
      </div>
      <p className={s.verdict} aria-live="polite"><em>{word}.</em> {why}</p>
    </div>
  );
}
