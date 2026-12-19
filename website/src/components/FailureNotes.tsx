"use client";

import { useState } from "react";
import { ReplayPlayer, analyze, type PlayerCtx } from "./ReplayPlayer";
import { Disclosure } from "./ui/Disclosure";
import { motion, useReducedMotion } from "./ui/motion";
import c from "./FailureNotes.module.css";
import type { ReplayIndexItem } from "@/lib/types";

type Reason = "holes" | "height" | "bumps";
const COLORS: Record<Reason, string> = { holes: "var(--p-z)", height: "var(--p-o)", bumps: "var(--p-i)" };

// Drawn over the board (viewBox = board cells, so 1 unit = 1 cell). Computed from the frame shown.
function Overlay({ frame, reason }: { frame: { board: number[][] } | null; reason: Reason }) {
  const reduce = useReducedMotion();
  if (!frame) return null;
  const a = analyze(frame.board);
  const fade = reduce ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.35 } };
  let body: React.ReactNode = null;
  if (reason === "holes") {
    body = (
      <>
        {a.holes.map((h) => (
          <motion.rect key={`h${h.r}-${h.c}`} x={h.c + 0.1} y={h.r + 0.1} width={0.8} height={0.8} rx={0.12}
            fill="rgba(242,85,90,0.28)" stroke={COLORS.holes} strokeWidth={0.12} {...fade} />
        ))}
        {a.covers.map((h) => (
          <motion.rect key={`c${h.c}`} x={h.c + 0.06} y={h.r + 0.06} width={0.88} height={0.88} rx={0.14}
            fill="none" stroke="#fff" strokeWidth={0.1} strokeDasharray="0.22 0.18" {...fade} />
        ))}
      </>
    );
  } else if (reason === "height") {
    const y = a.rows - a.peak;
    body = (
      <>
        <motion.rect x={0} y={y} width={a.cols} height={a.peak} fill="rgba(242,201,76,0.14)" {...fade} />
        <motion.line x1={0} x2={a.cols} y1={y} y2={y} stroke={COLORS.height} strokeWidth={0.16} strokeDasharray="0.5 0.3" {...fade} />
      </>
    );
  } else {
    let d = "";
    a.heights.forEach((h, i) => { const yy = a.rows - h; d += `${i === 0 ? "M" : "L"}${i} ${yy} L${i + 1} ${yy} `; });
    body = (
      <motion.path d={d} fill="none" stroke={COLORS.bumps} strokeWidth={0.18} strokeLinejoin="round" strokeLinecap="round"
        {...(reduce ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.7, ease: [0.23, 1, 0.32, 1] as const } })} />
    );
  }
  return (
    <svg className={c.overlay} viewBox={`0 0 ${a.cols} ${a.rows}`} preserveAspectRatio="none" aria-hidden="true">
      <g key={reason}>{body}</g>
    </svg>
  );
}

function Notes({ ctx, reason, setReason, bestMean, bestLabel }: {
  ctx: PlayerCtx; reason: Reason; setReason: (r: Reason) => void; bestMean: number | null; bestLabel: string | null;
}) {
  const a = ctx.frame ? analyze(ctx.frame.board) : null;
  const rows: { id: Reason; title: string; text: string }[] = [
    { id: "holes", title: "Holes", text: a ? (a.holes.length ? `${a.holes.length} gap${a.holes.length === 1 ? "" : "s"} buried under blocks. A row with a gap cannot clear.` : "No gaps yet. Scrub forward.") : "Loading." },
    { id: "height", title: "Height", text: a ? `Stack peaks at ${a.peak} of ${a.rows} rows. ${a.peak >= 14 ? "Little room for the next piece." : a.peak >= 8 ? "Climbing. Scrub on." : "Still low. Scrub on and watch it climb."}` : "Loading." },
    { id: "bumps", title: "Bumps", text: a ? `The surface jumps ${a.bump} cells up and down. ${a.bump >= 12 ? "Pieces fit badly." : "Still fairly flat."}` : "Loading." },
  ];
  const first = ctx.markers[0];
  return (
    <div className={c.notes}>
      <ul className={c.list}>
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" className={c.reason} aria-pressed={reason === r.id} onClick={() => setReason(r.id)}>
              <span className={c.swatch} style={{ background: COLORS[r.id] }} aria-hidden="true" />
              <span className={c.rTitle}>{r.title}</span>
              <span className={c.rText}>{r.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className={c.row}>
        <button type="button" className={c.jump} disabled={first === undefined} onClick={() => { setReason("holes"); if (first !== undefined) ctx.seek(first); }}>
          Jump to the first hole
        </button>
        <p className={c.verdict}>
          This game: <b>{ctx.item.lines}</b> lines in <b>{ctx.item.pieces}</b> pieces.
          {bestMean !== null && bestLabel && <> {bestLabel} averages <b>{bestMean.toFixed(1)}</b> lines.</>}
        </p>
      </div>
      <Disclosure summary="Why can this happen?">
        <ul className={c.why}>
          <li>The agent sees a few numbers, not the full shape.</li>
          <li>It scores only the board after this piece, with no lookahead.</li>
          <li>A hole stays until every row above it clears.</li>
        </ul>
      </Disclosure>
    </div>
  );
}

// The failure replay: scrub markers where holes appear, a game-over moment, and reasons that point at the board.
export function FailureStudy({ item, methodLabels, pieceCap, bestMean, bestLabel }: {
  item: ReplayIndexItem; methodLabels: Record<string, string>; pieceCap?: number; bestMean: number | null; bestLabel: string | null;
}) {
  const [reason, setReason] = useState<Reason>("holes");
  return (
    <ReplayPlayer
      items={[item]}
      methodLabels={methodLabels}
      showTabs={false}
      idPrefix="fail"
      pieceCap={pieceCap}
      holeMarkers
      sideBelow
      renderOverlay={({ frame }) => <Overlay frame={frame} reason={reason} />}
      renderSide={(ctx) => <Notes ctx={ctx} reason={reason} setReason={setReason} bestMean={bestMean} bestLabel={bestLabel} />}
    />
  );
}
