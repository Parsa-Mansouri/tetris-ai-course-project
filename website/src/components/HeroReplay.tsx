"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BoardCanvas } from "./BoardCanvas";
import { PlayIcon } from "./ReplayPlayer";
import { usePlayer, useReplay } from "@/lib/replay";
import { AnimatedNumber, SpringBar, useReducedMotion } from "./ui/motion";
import s from "./HeroReplay.module.css";

// Client-side features of the frame being shown (same idea as the agent's inputs).
export function frameFeatures(board: number[][]) {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const heights: number[] = [];
  let holes = 0;
  for (let c = 0; c < cols; c++) {
    let top = rows;
    for (let r = 0; r < rows; r++) {
      if (board[r][c]) {
        if (top === rows) top = r;
      } else if (top !== rows) holes++;
    }
    heights.push(rows - top);
  }
  const height = heights.reduce((a, b) => a + b, 0);
  let bump = 0;
  for (let c = 0; c < cols - 1; c++) bump += Math.abs(heights[c] - heights[c + 1]);
  return { height, holes, bump };
}

// Display scale only (full bar = this value); not a result.
const CAP = { height: 90, holes: 12, bump: 30 };

// The "it plays" moment: the final agent, looping, plus a live "what the agent sees" panel.
export function HeroReplay({ file, label, footer }: { file: string | null; label: string; footer?: ReactNode }) {
  const state = useReplay(file);
  const reduced = useReducedMotion();
  const frames = state.status === "ready" ? state.replay.frames : null;
  const count = frames?.length ?? 0;

  // Animate only while on screen, and not while the pointer is over the board.
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const player = usePlayer(count, 2, true, visible && !hover);
  const { setIdx, setPlaying } = player;
  const started = useRef(false);
  useEffect(() => {
    if (state.status !== "ready" || started.current) return;
    started.current = true;
    setIdx(reduced ? state.replay.frames.length - 1 : 0);
    setPlaying(!reduced);
  }, [state, reduced, setIdx, setPlaying]);

  const frame = frames ? frames[Math.min(player.idx, count - 1)] : null;
  const f = useMemo(() => (frame ? frameFeatures(frame.board) : { height: 0, holes: 0, bump: 0 }), [frame]);
  const paused = !player.playing || hover;

  // Lines-cleared over the game (display only), downsampled; the dot follows the playhead.
  const spark = useMemo(() => {
    if (!frames || frames.length < 2) return null;
    const n = frames.length;
    const max = Math.max(1, frames[n - 1].lines ?? 1, ...frames.map((x) => x.lines ?? 0));
    const step = Math.max(1, Math.floor(n / 120));
    const pts: string[] = [];
    for (let i = 0; i < n; i += step) pts.push(`${((i / (n - 1)) * 200).toFixed(1)},${(58 - ((frames[i].lines ?? 0) / max) * 54).toFixed(1)}`);
    pts.push(`200,${(58 - ((frames[n - 1].lines ?? 0) / max) * 54).toFixed(1)}`);
    return { pts: pts.join(" "), max };
  }, [frames]);
  const cur = frame && spark && count > 1 ? { x: (Math.min(player.idx, count - 1) / (count - 1)) * 100, y: 58 - ((frame.lines ?? 0) / spark.max) * 54 } : null;

  const rows: { name: string; v: number; cap: number; color: string }[] = [
    { name: "Height", v: f.height, cap: CAP.height, color: "var(--p-j)" },
    { name: "Holes", v: f.holes, cap: CAP.holes, color: "var(--p-z)" },
    { name: "Bumpiness", v: f.bump, cap: CAP.bump, color: "var(--p-l)" },
  ];

  return (
    <div className={s.fig} ref={wrap}>
      <div className={s.stage}>
        <button
          type="button"
          className={s.panel}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setHover(false); }}
          onClick={player.toggle}
          disabled={!frames}
          aria-label={`${label} ${player.playing ? "Pause" : "Play"}`}
        >
          <BoardCanvas className={s.board} board={frame?.board ?? null} label="The trained agent playing Tetris" />
          <span className={s.badge} data-show={paused && !!frames} aria-hidden="true">
            <PlayIcon playing={false} /> paused
          </span>
        </button>

        <div className={s.side}>
          <p className={s.sideHead}>Lines cleared</p>
          <div className={s.lines}>
            <span className={s.linesNum}><AnimatedNumber value={frame?.lines ?? 0} /></span>
          </div>
          <div className={s.spark} aria-hidden="true">
            <svg viewBox="0 0 200 60" preserveAspectRatio="none" className={s.sparkSvg}>
              <line x1="0" y1="59" x2="200" y2="59" className={s.sparkBase} vectorEffect="non-scaling-stroke" />
              {spark && <polyline points={spark.pts} className={s.sparkLine} vectorEffect="non-scaling-stroke" />}
            </svg>
            {cur && <span className={s.sparkDot} style={{ left: `${cur.x}%`, top: `${(cur.y / 60) * 100}%` }} />}
          </div>
          <p className={s.sideHead}>Agent sees</p>
          <ul className={s.bars} aria-label="Board features of the current frame">
            {rows.map((r) => (
              <li key={r.name} className={s.bar}>
                <span className={s.barName}>{r.name}</span>
                <b className={s.barVal}><AnimatedNumber value={r.v} /></b>
                <span className="bar-track on-well"><SpringBar ratio={r.v / r.cap} color={r.color} /></span>
              </li>
            ))}
          </ul>
          <p className={s.hint}>{count ? "Hover or tap the board to pause." : "Loading the replay…"}</p>
        </div>
      </div>
      {footer}
    </div>
  );
}
