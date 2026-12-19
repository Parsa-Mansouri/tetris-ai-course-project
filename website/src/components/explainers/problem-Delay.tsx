"use client";

import { useEffect, useRef, useState } from "react";
import { PIECE_COLORS } from "@/lib/format";
import { SegmentedControl } from "../ui/SegmentedControl";
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "../ui/motion";
import s from "./problem.module.css";

type Choice = "flat" | "hole";
const C = 14;
const W = 6;
const H = 4;

const BOARDS: Record<Choice, { now: string[]; later: string[]; hole?: [number, number]; clear?: number }> = {
  flat: { now: ["......", "......", "......", "XXXXX."], later: ["......", "......", "...XX.", "XXXXXX"], clear: 3 },
  hole: { now: ["......", "......", "....XX", "XXXX.X"], later: ["...XX.", ".XXXXX", "....XX", "XXXX.X"], hole: [3, 4] },
};

function Mini({ rows, hole, clear, show }: { rows: string[]; hole?: [number, number]; clear?: number; show: boolean }) {
  return (
    <svg className={s.mini} viewBox={`0 0 ${W * C} ${H * C}`} aria-hidden="true">
      <rect width={W * C} height={H * C} rx={4} fill="#15171f" />
      {rows.map((row, r) => [...row].map((ch, c) => ch === "X" ? (
        <rect key={`${r}${c}`} x={c * C + 1} y={r * C + 1} width={C - 2} height={C - 2} rx={2} fill={PIECE_COLORS[(c % 7) + 1]} />
      ) : null))}
      {hole && (
        <motion.rect x={hole[1] * C + 2} y={hole[0] * C + 2} width={C - 4} height={C - 4} rx={2}
          fill="none" stroke={PIECE_COLORS[5]} strokeWidth={1.6} strokeDasharray="3 2"
          initial={false} animate={{ opacity: show ? 1 : 0 }} transition={{ duration: 0.25 }} />
      )}
      {clear !== undefined && (
        <motion.rect x={0} y={clear * C} width={W * C} height={C} fill="#fff"
          style={{ transformOrigin: "0 50%", transformBox: "fill-box" }}
          initial={false} animate={{ opacity: show ? 0.85 : 0, transform: show ? "scaleX(1)" : "scaleX(0)" }}
          transition={{ duration: 0.35 }} />
      )}
    </svg>
  );
}

// One placement now, a very different board later. Pick the good or the bad placement and watch time pass.
export function Delay({ gamma }: { gamma?: number }) {
  const [choice, setChoice] = useState<Choice>("flat");
  const [done, setDone] = useState(false);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const p = useMotionValue(0);
  const x = useTransform(p, (v) => `${v * 100}%`);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) { p.set(1); return; }
    p.set(0);
    const c = animate(p, 1, { duration: 1.6, ease: [0.4, 0, 0.2, 1], onComplete: () => setDone(true) });
    return () => c.stop();
  }, [choice, run, inView, reduce, p]);

  const shown = reduce ? inView : done;
  const b = BOARDS[choice];
  const k = 5;
  return (
    <div className={s.viz} ref={ref}>
      <SegmentedControl label="Where to put the piece" value={choice} onChange={(c) => { setDone(false); setChoice(c); }}
        options={[{ value: "flat", label: "Flat" }, { value: "hole", label: "Leave a gap" }]} />
      <div className={s.scene}>
        <div>
          <Mini rows={b.now} hole={b.hole} show />
          <p className={s.lab}>now</p>
        </div>
        <div className={s.track} aria-hidden="true">
          <div className={s.trackLine} />
          {Array.from({ length: k }, (_, i) => <span key={i} className={s.trackDot} style={{ left: `${(i / (k - 1)) * 100}%` }} />)}
          <div style={{ position: "absolute", inset: 0, right: 0 }}>
            <motion.div className={s.marker} style={{ left: x }}>
              <div className={s.markerDot} style={{ left: 0 }} />
            </motion.div>
          </div>
        </div>
        <div>
          <Mini rows={b.later} hole={b.hole} clear={b.clear} show={shown} />
          <p className={s.lab}>{k} pieces on</p>
        </div>
      </div>
      <p className={`${s.verdict} ${choice === "flat" ? s.good : s.bad}`} aria-live="polite">
        {shown ? (choice === "flat" ? "Row clears. Reward comes now." : "Gap stays buried. Cost comes late.") : "\u00a0"}
      </p>
      <div className={s.row}>
        <button type="button" className={`${s.btn} ${s.ghost}`} onClick={() => { setDone(false); setRun((n) => n + 1); }}>Replay</button>
        {gamma !== undefined && <p className={s.note}>With γ = {gamma}, a reward {k} steps away counts <b>{(gamma ** k).toFixed(2)}×</b> as much.</p>}
      </div>
    </div>
  );
}
