"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { PIECE_COLORS } from "@/lib/format";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Slider } from "../ui/Slider";
import { Tetromino } from "../ui/Tetromino";
import { motion, useReducedMotion } from "../ui/motion";
import s from "./mdp.module.css";

const COLS = 10;
const ROWS = 20;
const CELL = 20;
const SPAWN = 3; // example spawn column (illustrative)
const SHAPES: Record<number, [number, number][]> = {
  1: [[0, 0], [1, 0], [2, 0], [3, 0]], 2: [[0, 0], [1, 0], [0, 1], [1, 1]], 3: [[1, 0], [0, 1], [1, 1], [2, 1]],
  4: [[1, 0], [2, 0], [0, 1], [1, 1]], 5: [[0, 0], [1, 0], [1, 1], [2, 1]], 6: [[0, 0], [0, 1], [1, 1], [2, 1]], 7: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
type Cells = [number, number][];

function rotate(cells: Cells, turns: number): { cells: Cells; w: number; h: number } {
  let c = cells;
  for (let i = 0; i < turns; i++) {
    const r = c.map(([x, y]): [number, number] => [-y, x]);
    const mx = Math.min(...r.map((p) => p[0])), my = Math.min(...r.map((p) => p[1]));
    c = r.map(([x, y]): [number, number] => [x - mx, y - my]);
  }
  return { cells: c, w: Math.max(...c.map((p) => p[0])) + 1, h: Math.max(...c.map((p) => p[1])) + 1 };
}

const RAW_OF = (x: number, r: number) => [
  ...Array.from({ length: r }, () => "turn cw"),
  ...Array.from({ length: Math.abs(x - SPAWN) }, () => (x < SPAWN ? "left" : "right")),
  "hard drop",
];

// Pick a piece, a column and a turn. The ghost shows where it lands. "Drop it" collapses the raw moves into one action.
export function Placement({ board, nActions, children }: { board: number[][] | null; nActions: number; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [kind, setKind] = useState(3);
  const [x, setX] = useState(4);
  const [rot, setRot] = useState(1);
  const [phase, setPhase] = useState<"idle" | "raw" | "one">("idle");
  const [dropKey, setDropKey] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const { cells, w } = rotate(SHAPES[kind], rot);
  const maxX = COLS - w;
  const cx = Math.min(x, maxX);
  const grid = board ?? Array.from({ length: ROWS }, () => Array(COLS).fill(0) as number[]);
  const hits = (y: number) => cells.some(([dx, dy]) => {
    const yy = y + dy;
    return yy >= ROWS || (yy >= 0 && grid[yy]?.[cx + dx]);
  });
  let ly = -4;
  while (!hits(ly + 1)) ly++;
  const action = 4 * cx + rot;
  const raw = RAW_OF(cx, rot);

  const reset = () => { setPhase("idle"); setDropKey(0); if (timer.current) clearTimeout(timer.current); };
  const pick = (fn: () => void) => { reset(); fn(); };

  const drop = () => {
    if (timer.current) clearTimeout(timer.current);
    setDropKey((k) => k + 1);
    if (reduce) { setPhase("one"); return; }
    setPhase("raw");
    timer.current = setTimeout(() => setPhase("one"), 700 + raw.length * 130);
  };

  const color = PIECE_COLORS[kind];
  return (
    <div className={s.place}>
      <div className={s.col}>
        <div className={s.stage}>
          <div className={s.boardBox}>
            <svg className={s.boardSvg} viewBox={`0 0 ${COLS * CELL} ${ROWS * CELL}`} role="img"
              aria-label={`Board with a ghost piece landing in column ${cx}, turn ${rot}.`}>
              {grid.map((row, r) => row.map((id, c) => id ? (
                <rect key={`${r}-${c}`} x={c * CELL + 1} y={r * CELL + 1} width={CELL - 2} height={CELL - 2} rx={3} fill={PIECE_COLORS[id]} opacity={0.5} />
              ) : null))}
              <motion.g initial={false} animate={{ transform: `translate(${cx * CELL}px,${ly * CELL}px)` }}
                transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.35, bounce: 0.1 }}>
                {cells.map(([dx, dy]) => (
                  <rect key={`g${dx}${dy}`} x={dx * CELL + 2} y={dy * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3}
                    fill={color} fillOpacity={0.3} stroke={color} strokeWidth={2} strokeDasharray="4 3" />
                ))}
              </motion.g>
              {dropKey > 0 && (
                <motion.g key={dropKey} initial={reduce ? false : { transform: `translate(${cx * CELL}px,${-4 * CELL}px)` }}
                  animate={{ transform: `translate(${cx * CELL}px,${ly * CELL}px)` }}
                  transition={reduce ? { duration: 0 } : { duration: 0.55, ease: [0.55, 0, 1, 0.6] }}>
                  {cells.map(([dx, dy]) => (
                    <rect key={`d${dx}${dy}`} x={dx * CELL + 1} y={dy * CELL + 1} width={CELL - 2} height={CELL - 2} rx={3} fill={color} />
                  ))}
                </motion.g>
              )}
            </svg>
          </div>
            <div className={s.aPieces}>
              <p className={s.ctlLabel}>Piece</p>
              <div className={s.pieces} role="radiogroup" aria-label="Piece">
                {[1, 2, 3, 4, 5, 6, 7].map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={k === kind} aria-label={`Piece ${"IOTSZJL"[k - 1]}`}
                    className={s.pieceBtn} onClick={() => pick(() => setKind(k))}>
                    <Tetromino kind={k} size={k === 1 ? 17 : 14} />
                  </button>
                ))}
              </div>
            </div>
            <div className={s.aSlider}><Slider label="Column" value={cx} min={0} max={Math.max(maxX, 1)} step={1} onChange={(v) => pick(() => setX(Math.min(v, maxX)))} /></div>
            <div className={s.aTurn}>
              <p className={s.ctlLabel}>Turn</p>
              <div className={s.segs}><SegmentedControl label="Turns" value={String(rot)} onChange={(v) => pick(() => setRot(Number(v)))}
                options={[0, 1, 2, 3].map((r) => ({ value: String(r), label: String(r) }))} /></div>
            </div>
            <button type="button" className={`${s.dropBtn} ${s.aDrop}`} onClick={drop}>Drop it</button>
            {children && <div className={s.aMore}>{children}</div>}
        </div>
      </div>

      <div className={s.col}>
        <div className={s.rawBox} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "idle" && (
              <motion.div key="idle" exit={{ opacity: 0 }}>
                <p className={s.rawHead}>This placement is {raw.length} raw moves. Press Drop it.</p>
                <div className={`${s.chips} ${s.ghostChips}`} aria-hidden="true">
                  {raw.map((m, i) => <span key={i} className={s.chip}>{m}</span>)}
                </div>
              </motion.div>
            )}
            {phase === "raw" && (
              <motion.div key="raw" exit={{ opacity: 0, transform: "scale(0.6)", transition: { duration: 0.22 } }}>
                <p className={s.rawHead}>{raw.length} raw {raw.length === 1 ? "move" : "moves"}</p>
                <div className={s.chips}>
                  {raw.map((m, i) => (
                    <motion.span key={i} className={s.chip} initial={{ opacity: 0, transform: "translateY(8px)" }}
                      animate={{ opacity: 1, transform: "translateY(0px)" }} transition={{ delay: i * 0.12, duration: 0.25 }}>{m}</motion.span>
                  ))}
                </div>
              </motion.div>
            )}
            {phase === "one" && (
              <motion.div key="one" initial={reduce ? false : { opacity: 0, transform: "scale(0.7)" }}
                animate={{ opacity: 1, transform: "scale(1)" }} transition={{ type: "spring", duration: 0.45, bounce: 0.3 }}>
                <p className={s.rawHead}>{raw.length} raw {raw.length === 1 ? "move" : "moves"} become one action</p>
                <span className={s.one}>action {action}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className={s.actionLine}>
          column {cx}, turn {rot}: action <b>{action}</b> of {nActions}
        </p>
        <div className={s.padScroll}><div className={s.pad} role="radiogroup" aria-label="All placements: tap one">
          <span />
          {Array.from({ length: COLS }, (_, c) => <span key={c} className={s.padH}>{c}</span>)}
          {[0, 1, 2, 3].map((r) => {
            const w2 = rotate(SHAPES[kind], r).w;
            return [
              <span key={`l${r}`} className={s.padR}>t{r}</span>,
              ...Array.from({ length: COLS }, (_, c) => {
                const masked = c > COLS - w2;
                return (
                  <button key={`${r}-${c}`} type="button" role="radio" className={s.cell}
                    aria-checked={c === cx && r === rot} data-masked={masked} aria-disabled={masked}
                    aria-label={`Column ${c}, turn ${r}, action ${4 * c + r}${masked ? ", illegal" : ""}`}
                    tabIndex={c === cx && r === rot ? 0 : -1}
                    onClick={() => { if (!masked) pick(() => { setX(c); setRot(r); }); }} />
                );
              }),
            ];
          })}
        </div></div>
        <p className={s.padNote}>40 cells = 4 turns × 10 columns. Empty outlines are masked: the piece would leave the board.</p>
      </div>
    </div>
  );
}
