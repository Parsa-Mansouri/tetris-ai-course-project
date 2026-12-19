"use client";

import { useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { SegmentedControl } from "../ui/SegmentedControl";
import { motion, useInView, useReducedMotion } from "../ui/motion";
import s from "./mdp.module.css";

type Part = "S" | "A" | "P" | "R" | "G";
const PARTS: { value: Part; label: string }[] = [
  { value: "S", label: "S" }, { value: "A", label: "A" }, { value: "P", label: "P" }, { value: "R", label: "R" }, { value: "G", label: "γ" },
];

// Agent and game talk in a loop. Click a part (or a letter) to see its one-line meaning.
export function Loop({ gamma, cap, nActions }: { gamma?: number; cap?: number; nActions: number }) {
  const [part, setPart] = useState<Part>("A");
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const play = inView && !reduce;

  const says: Record<Part, { name: string; text: string }> = {
    S: { name: "State", text: "The 20 by 10 board and the falling piece. Fully visible." },
    A: { name: "Action", text: `One of ${nActions} placements: 10 columns times 4 turns. Illegal ones are masked.` },
    P: { name: "Transition", text: "The drop is exact. The next piece is random, from a 7-bag." },
    R: { name: "Reward", text: "+1 per piece, +10 × lines² when rows clear, 0 when the game ends." },
    G: { name: "Discount", text: gamma !== undefined ? `γ = ${gamma}. A reward k steps away counts γ^k.${cap ? ` Games also stop at ${cap} pieces.` : ""}` : "How much later rewards count." },
  };
  const dim = (p: Part) => ({ opacity: part === p ? 1 : 0.6 });
  const tr = reduce ? { duration: 0 } : { duration: 0.2 };
  const col: Record<Part, string> = { A: "var(--c-a)", S: "var(--c-c)", R: "var(--c-b)", P: "var(--c-c)", G: "var(--c-a)" };
  const ring = (p: Part) => (part === p ? { stroke: "var(--ink)", strokeWidth: 3 } : { stroke: "none" });

  const dot = ["translate(134px,92px)", "translate(200px,46px)", "translate(266px,92px)", "translate(266px,116px)", "translate(200px,116px)", "translate(134px,116px)", "translate(134px,92px)"];
  const dotT = [0, 0.25, 0.5, 0.55, 0.75, 0.95, 1];
  const dot2 = ["translate(266px,142px)", "translate(266px,142px)", "translate(200px,194px)", "translate(134px,142px)", "translate(134px,142px)"];
  const dot2T = [0, 0.55, 0.75, 0.95, 1];
  const glyph = { S: "S", A: "A", P: "P", R: "R", G: "γ" }[part];

  return (
    <div className={s.loopWrap} ref={ref}>
      <div className={s.svgBox}>
      <svg className={s.svg} viewBox="0 8 400 208" role="img"
        aria-label="Loop: the agent sends an action to the game; the game returns the next state and a reward.">
        <defs>
          <marker id="mdp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 z" fill="context-stroke" />
          </marker>
        </defs>
        {/* action */}
        <motion.g className={s.hit} onClick={() => setPart("A")} initial={false} animate={dim("A")} transition={tr}>
          <path d="M134 92 C170 32 230 32 266 92" fill="none" stroke="transparent" strokeWidth={24} />
          <path d="M134 92 C170 32 230 32 266 92" fill="none" stroke={col.A} strokeWidth={3} markerEnd="url(#mdp-arrow)" />
          <text className={s.lbl} x={200} y={30} textAnchor="middle" fill={col.A}>action a</text>
        </motion.g>
        {/* state */}
        <motion.g className={s.hit} onClick={() => setPart("S")} initial={false} animate={dim("S")} transition={tr}>
          <path d="M266 116 L134 116" fill="none" stroke="transparent" strokeWidth={22} />
          <path d="M266 116 L134 116" fill="none" stroke={col.S} strokeWidth={3} markerEnd="url(#mdp-arrow)" />
          <text className={s.lbl} x={200} y={106} textAnchor="middle" fill={col.S}>state s′</text>
        </motion.g>
        {/* reward */}
        <motion.g className={s.hit} onClick={() => setPart("R")} initial={false} animate={dim("R")} transition={tr}>
          <path d="M266 142 C230 222 170 222 134 142" fill="none" stroke="transparent" strokeWidth={24} />
          <path d="M266 142 C230 222 170 222 134 142" fill="none" stroke={col.R} strokeWidth={3} markerEnd="url(#mdp-arrow)" />
          <text className={s.lbl} x={200} y={158} textAnchor="middle" fill={col.R}>reward r</text>
        </motion.g>
        {/* agent (gamma) */}
        <motion.g className={s.node} onClick={() => setPart("G")} initial={false} transition={tr}>
          <rect x={4} y={64} width={130} height={92} rx={12} fill="var(--c-a)" {...ring("G")} />
          <text className={s.nodeT} x={69} y={104} textAnchor="middle" fill="#fff">Agent</text>
          <text className={s.nodeS} aria-hidden="true" x={69} y={128} textAnchor="middle" fill="#fff">learns from r</text>
        </motion.g>
        {/* game (transition) */}
        <motion.g className={s.node} onClick={() => setPart("P")} initial={false} transition={tr}>
          <rect x={266} y={64} width={130} height={92} rx={12} fill="var(--c-c)" {...ring("P")} />
          <text className={s.nodeT} x={331} y={104} textAnchor="middle" fill="#fff">Tetris</text>
          <text className={s.nodeS} aria-hidden="true" x={331} y={128} textAnchor="middle" fill="#fff">random pieces</text>
        </motion.g>
        {/* travelling tokens */}
        <motion.rect x={-6} y={-6} width={12} height={12} rx={3} fill="var(--p-o)" stroke="var(--ink)" strokeWidth={1}
          initial={false}
          animate={play ? { transform: dot } : { transform: dot[0] }}
          transition={play ? { duration: 4.2, ease: "linear", repeat: Infinity, times: dotT } : { duration: 0 }} />
        <motion.rect x={-5} y={-5} width={10} height={10} rx={2.5} fill="var(--p-s)" stroke="var(--ink)" strokeWidth={1}
          initial={false}
          animate={play ? { transform: dot2, opacity: [0, 0, 1, 1, 0] } : { transform: dot2[0], opacity: 0 }}
          transition={play ? { duration: 4.2, ease: "linear", repeat: Infinity, times: dot2T } : { duration: 0 }} />
      </svg>
      </div>
      <div className={s.loopSide}>
        <div aria-live="polite" className={s.say}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={part} className={s.sayIn}
              initial={reduce ? false : { opacity: 0, transform: "translateY(6px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}>
              <span className={s.glyph} aria-hidden="true">{glyph}</span>
              <span className={s.sayText}><b>{says[part].name}.</b> {says[part].text}</span>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className={s.segs}><SegmentedControl label="Part of the MDP" role="tablist" value={part} onChange={setPart} options={PARTS} /></div>
      </div>
    </div>
  );
}
