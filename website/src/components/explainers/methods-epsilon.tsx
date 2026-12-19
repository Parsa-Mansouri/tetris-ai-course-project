"use client";

import { useRef, useState, type ReactNode } from "react";
import { Slider } from "../ui/Slider";
import { motion, animate, SPRING, useReducedMotion } from "../ui/motion";
import s from "./methods-toys.module.css";

const W = 300, H = 110, PX = 20, PY = 8;

// Epsilon schedule toy. eps0, epsMin, d and episodes come from the data files.
export function Epsilon({ eps0, epsMin, d, episodes, eq }: { eps0: number; epsMin: number; d: number; episodes: number; eq: ReactNode }) {
  const [k, setK] = useState(Math.round(episodes * 0.1 / 5) * 5);
  const [flips, setFlips] = useState<boolean[]>([]); // true = explore
  const [face, setFace] = useState<boolean | null>(null);
  const coin = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const eps = (x: number) => Math.max(epsMin, eps0 * Math.pow(d, x));
  const e = eps(k);
  const X = (x: number) => PX + (x / episodes) * (W - 2 * PX);
  const Y = (v: number) => H - PY - (v / eps0) * (H - 2 * PY);
  const pts = Array.from({ length: 61 }, (_, i) => (i / 60) * episodes);
  const path = pts.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(eps(x)).toFixed(1)}`).join(" ");
  const flip = (count: number) => {
    const res = Array.from({ length: count }, () => Math.random() < e);
    setFlips((old) => [...old, ...res].slice(-20));
    setFace(res[res.length - 1]);
    if (!reduce && coin.current) animate(coin.current, { transform: ["rotateY(0deg)", "rotateY(540deg)"] }, { duration: 0.6, ease: [0.23, 1, 0.32, 1] });
  };
  const nExp = flips.filter(Boolean).length;
  const pct = Math.round(e * 100);
  return (
    <div className={s.toy}>
      {eq}
      <div className={s.epsSlider}><Slider label={`Episode k (of ${episodes})`} value={k} onChange={setK} min={0} max={episodes} step={5} format={(v) => String(v)} /></div>
      <div className={s.eps}>
        <svg className={s.epsfig} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Epsilon against episode. At episode ${k}, epsilon is ${e.toFixed(2)}.`}>
          <line x1={PX} x2={W - PX} y1={Y(0)} y2={Y(0)} stroke="var(--rule-soft)" />
          <motion.path d={path} fill="none" stroke="var(--c-a)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
            initial={reduce ? false : { pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: [0.23, 1, 0.32, 1] }} />
          <line x1={X(k)} x2={X(k)} y1={Y(e)} y2={Y(0)} stroke="var(--ink-3)" strokeDasharray="2 3" />
          <g style={{ transform: `translate(${X(k)}px, ${Y(e)}px)` }}>
            <circle r={6} fill="var(--p-z)" stroke="var(--paper)" strokeWidth={2} />
          </g>
          
          <text x={PX} y={H} >k=0</text>
          <text x={W - PX} y={H} textAnchor="end">{episodes}</text>
          <text x={PX - 5} y={Y(eps0) + 3} textAnchor="end">{eps0}</text>
          <text x={PX - 5} y={Y(0) + 3} textAnchor="end">0</text>
        </svg>
      </div>
      <div className={s.epsrow}>
        <div className={s.coin}>
          <div ref={coin} className={s.coinface} style={{ background: face === null ? "var(--c-e)" : face ? "var(--p-z-ink)" : "var(--c-a)" }}>
            {face === null ? "?" : face ? "random" : "best"}
          </div>
        </div>
        <div>
          <div className={s.split} aria-hidden="true">
            <motion.span style={{ background: "var(--p-z-ink)", transformOrigin: "0 50%" }} initial={false} animate={{ transform: `scaleX(${e})` }} transition={reduce ? { duration: 0 } : SPRING.soft} />
          </div>
          <div className={s.legend}><span>explore {pct}%</span><span>exploit {100 - pct}%</span></div>
          <div className={s.flipbtn}>
            <button type="button" className={s.go} onClick={() => flip(1)}>Flip</button>
            <button type="button" className={s.outl} onClick={() => flip(20)}>Flip 20</button>
          </div>
        </div>
      </div>
      <div className={s.tally} aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => {
          const idx = i - (20 - flips.length);
          const val = idx >= 0 ? flips[idx] : undefined;
          return <span key={i} style={val === undefined ? undefined : { background: val ? "var(--p-z-ink)" : "var(--c-a)" }} />;
        })}
      </div>
      <p className={s.tallyline} aria-live="polite">{flips.length ? `${nExp} of last ${flips.length} were random moves` : "Red = random move, blue = best move"}</p>
    </div>
  );
}
