"use client";

import { useState, type ReactNode } from "react";
import { Slider } from "../ui/Slider";
import { AnimatedNumber, motion, SPRING, useReducedMotion } from "../ui/motion";
import s from "./methods-toys.module.css";

// Worked-example steppers. The numbers are the hand-worked exam example from docs/EXPLAIN.md.
// They are teaching inputs (an example), not results. alpha and gamma start at the project values.

const r = (v: number) => Math.round(v * 1e6) / 1e6;
const f3 = (v: number) => v.toFixed(3);
const sgn = (v: number, d: number) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);
const neg = (v: number, d = 3) => v.toFixed(d).replace("-", "−");

function Controls({ step, last, onStep, onReset, say }: { step: number; last: number; onStep: () => void; onReset: () => void; say: string }) {
  return (
    <div className={s.ctrl}>
      <div className={s.btns}>
        <button type="button" className={s.go} onClick={step >= last ? onReset : onStep}>
          {step >= last ? "Again" : step === 0 ? "Step" : "Next step"}
        </button>
        {step > 0 && step < last && <button type="button" className={s.ghost} onClick={onReset}>Reset</button>}
      </div>
      <span className={s.count} aria-hidden="true">{step} / {last}</span>
      <div className={s.sayBox}>
        <p className={s.capIn}>Worked example, made-up numbers</p>
        <p className={s.say} aria-live="polite">{say}</p>
      </div>
    </div>
  );
}

function Row({ on, label, sub, value, big, children }: { on: boolean; label: ReactNode; sub?: string; value?: ReactNode; big?: boolean; children?: ReactNode }) {
  return (
    <div className={s.row} data-on={on}>
      <div className={s.rl}>{label}{sub && <small>{sub}</small>}</div>
      {value !== undefined && <div className={`${s.rv} ${big ? s.big : ""}`}>{on ? value : "–"}</div>}
      {children}
    </div>
  );
}

function Sliders({ alpha, gamma, onAlpha, onGamma, aMax, aStep, aFmt }: {
  alpha: number; gamma: number; onAlpha: (v: number) => void; onGamma: (v: number) => void; aMax: number; aStep: number; aFmt: (v: number) => string;
}) {
  return (
    <div className={s.sliders}>
      <Slider label="Rate α" value={alpha} onChange={(v) => onAlpha(r(v))} min={aStep} max={aMax} step={aStep} format={aFmt} />
      <Slider label="Discount γ" value={gamma} onChange={(v) => onGamma(r(v))} min={0} max={1} step={0.05} format={(v) => v.toFixed(2)} />
    </div>
  );
}

/* ---------------- Method A ---------------- */
const NAMES = ["height", "max h", "holes", "bump", "lines", "topout", "bias"];
const W = [-0.5, -1.0, -2.0, -0.5, 2.0, -3.0, 1.0];
const F = [0.30, 0.25, 0.04, 0.10, 0.25, 0, 1];
const F1 = [0.32, 0.25, 0.04, 0.12, 0, 0, 1];
const F2 = [0.28, 0.20, 0.06, 0.08, 0, 0, 1];
const FX = [0, 0, 0, 0, 1, 0, 1]; // illegal action: looks great (Q = 3.0) but must be ignored
const dot = (a: number[], b: number[]) => a.reduce((t, x, i) => t + x * b[i], 0);
const SAY_A = [
  "Press Step to run one learning update.",
  "Q is a weighted sum: w · f.",
  "Best legal next move. The illegal one is skipped.",
  "Target = reward + discounted best future.",
  "Difference = target − current guess.",
  "Every weight moves by α · difference · its feature.",
];

export function StepperA({ alpha0, gamma0, eq }: { alpha0: number; gamma0: number; eq: ReactNode }) {
  const [step, setStep] = useState(0);
  const [alpha, setAlpha] = useState(alpha0);
  const [gamma, setGamma] = useState(gamma0);
  const reduce = useReducedMotion();
  const R = 1;
  const q = dot(W, F);
  const q1 = dot(W, F1), q2 = dot(W, F2), qx = dot(W, FX);
  const best = Math.max(q1, q2);
  const target = R + gamma * best;
  const diff = target - q;
  const nw = W.map((w, i) => w + alpha * diff * F[i]);
  const done = step >= 5;
  return (
    <div className={s.toy}>
      {eq}
      <Controls step={step} last={5} onStep={() => setStep((x) => x + 1)} onReset={() => setStep(0)} say={SAY_A[step]} />
      <Sliders alpha={alpha} gamma={gamma} onAlpha={setAlpha} onGamma={setGamma} aMax={0.1} aStep={0.005} aFmt={(v) => v.toFixed(3)} />
      <div className={s.calc}>
        <Row on={step >= 1} label="Current guess Q(s,a)" sub="w · f(s,a)" value={f3(q)} />
        <Row on={step >= 2} label="Best next value" sub="max over legal a′">
          <div className={s.chips}>
            <div className={s.chip} data-off={step < 2} data-best={step >= 2 && q1 >= q2}>a₁<b>{step >= 2 ? f3(q1) : "–"}</b></div>
            <div className={s.chip} data-off={step < 2} data-best={step >= 2 && q2 > q1}>a₂<b>{step >= 2 ? f3(q2) : "–"}</b></div>
            <div className={s.chip} data-off={step < 2} data-illegal={step >= 2}>illegal<b>{step >= 2 ? f3(qx) : "–"}</b></div>
          </div>
        </Row>
        <Row on={step >= 3} label="Target" sub={`${R} + ${gamma.toFixed(2)} × ${f3(best)}`} value={f3(target)} />
        <Row on={step >= 4} label="Difference" sub={`${f3(target)} − ${f3(q)}`} value={neg(diff)} big />
      </div>
      <div className={s.wt} role="table" aria-label="Weights before and after the update">
        <span className={`${s.wh}`}>feature</span><span className={s.wh}>f</span><span className={s.wh}>size</span><span className={s.wh} style={{ justifyContent: "flex-end" }}>weight</span>
        {NAMES.map((n, i) => {
          const val = done ? nw[i] : W[i];
          const d = nw[i] - W[i];
          const ratio = Math.min(1, Math.abs(val) / 3);
          return (
            <Frag key={n}>
              <span className={s.wn}>{n}</span>
              <span className={s.wf}>{F[i].toFixed(2)}</span>
              <span className={s.wbar} aria-hidden="true">
                <motion.span
                  style={{ left: val >= 0 ? "50%" : "0%", background: val >= 0 ? "var(--c-c)" : "var(--c-b)", transformOrigin: val >= 0 ? "0 50%" : "100% 50%" }}
                  initial={false}
                  animate={{ transform: `scaleX(${ratio})` }}
                  transition={reduce ? { duration: 0 } : SPRING.soft}
                />
              </span>
              <span className={s.ww}>
                <b style={{ fontWeight: 500 }}><AnimatedNumber value={val} digits={5} /></b>
                <span className={s.wd} data-on={done} data-zero={F[i] === 0}>{F[i] === 0 ? "same" : sgn(d, 5)}</span>
              </span>
            </Frag>
          );
        })}
      </div>
    </div>
  );
}

function Frag({ children }: { children: ReactNode }) { return <>{children}</>; }

/* ---------------- Method B ---------------- */
const SAY_B = [
  "Press Step to run one learning update.",
  "One cell of the table holds the current guess.",
  "Best legal next cell. Only that one counts.",
  "Sample = reward + discounted best future.",
  "Blend old guess and sample. Only this cell changes.",
];

export function StepperB({ alpha0, gamma0, eq }: { alpha0: number; gamma0: number; eq: ReactNode }) {
  const [step, setStep] = useState(0);
  const [alpha, setAlpha] = useState(alpha0);
  const [gamma, setGamma] = useState(gamma0);
  const Q = 2.0, nxt = [3.0, 5.0], R = 11; // one line cleared: R = 1 + 10
  const best = Math.max(...nxt);
  const sample = R + gamma * best;
  const nq = (1 - alpha) * Q + alpha * sample;
  const done = step >= 4;
  return (
    <div className={s.toy}>
      {eq}
      <Controls step={step} last={4} onStep={() => setStep((x) => x + 1)} onReset={() => setStep(0)} say={SAY_B[step]} />
      <Sliders alpha={alpha} gamma={gamma} onAlpha={setAlpha} onGamma={setGamma} aMax={1} aStep={0.05} aFmt={(v) => v.toFixed(2)} />
      <div className={s.calc}>
        <Row on={step >= 1} label="Current guess Q[key]" sub="look it up in the table" value={f3(Q)} />
        <Row on={step >= 2} label="Best next value" sub="max over legal next cells" value={f3(best)} />
        <Row on={step >= 3} label="Sample" sub={`${R} + ${gamma.toFixed(2)} × ${f3(best)}`} value={f3(sample)} />
        <Row on={step >= 4} label="New Q[key]" sub={`(1−${alpha.toFixed(2)})×${f3(Q)} + ${alpha.toFixed(2)}×${f3(sample)}`} value={f3(nq)} big />
      </div>
      <div className={s.cells} aria-label="Three cells of the Q-table">
        <div className={s.cell} data-hot={step >= 1}>
          <small>this key</small>
          <b><AnimatedNumber value={done ? nq : Q} digits={3} /></b>
        </div>
        {nxt.map((v, i) => (
          <div key={i} className={s.cell} data-max={step >= 2 && v === best} data-ghost={step >= 2 && v !== best}>
            <small>next key {i + 1}</small>
            <b>{v.toFixed(3)}</b>
          </div>
        ))}
      </div>
      <div className={s.qt} aria-hidden="true">
        <p className={s.qtCap}>The whole table: one cell per bin combination</p>
        <div className={s.qtGrid}>
          {Array.from({ length: 48 }, (_, i) => {
            const k = i === 14 ? 0 : i === 27 ? 1 : i === 33 ? 2 : -1;
            const hot = k === 0 && step >= 1;
            const look = k > 0 && step >= 2;
            const tint = `color-mix(in oklch, var(--c-b) ${6 + ((i * 37) % 7) * 3}%, transparent)`;
            return <span key={i} style={{ "--tint": tint } as React.CSSProperties} data-hot={hot} data-look={look} data-max={look && nxt[k - 1] === best} />;
          })}
        </div>
      </div>
    </div>
  );
}
