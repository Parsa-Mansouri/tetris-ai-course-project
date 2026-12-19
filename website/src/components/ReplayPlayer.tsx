"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BoardCanvas } from "./BoardCanvas";
import { Scrubber } from "./Scrubber";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Toggle } from "./ui/Toggle";
import { AnimatedNumber, SpringBar, motion, useInView, useReducedMotion } from "./ui/motion";
import c from "./ReplayPlayer.module.css";
import { usePlayer, useReplay } from "@/lib/replay";
import type { Frame, ReplayIndexItem, Stage } from "@/lib/types";

const SHORT: Record<string, string> = {
  early: "Early", middle: "Middle", final: "Final", other_final: "Other method", timelapse: "Time-lapse", long_1000: "Long game", failure: "Failure",
};
// Display scale for the little bars only (full bar = this value). Not a result.
const CAP = { height: 90, holes: 12, bump: 30 };

export function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  ) : (
    // the triangle is shifted right a little so it looks optically centred
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path transform="translate(1 0)" d="M8.5 5.2v13.6a1 1 0 0 0 1.5.9l10.6-6.8a1 1 0 0 0 0-1.8L10 4.3a1 1 0 0 0-1.5.9z" fill="currentColor" />
    </svg>
  );
}

// Everything we can read off a board (computed here, in the browser, from the frame).
export type BoardInfo = {
  rows: number; cols: number; heights: number[];
  holes: { r: number; c: number }[]; covers: { r: number; c: number }[];
  peak: number; agg: number; bump: number;
};
export function analyze(board: number[][]): BoardInfo {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const heights: number[] = [];
  const holes: { r: number; c: number }[] = [];
  const covers: { r: number; c: number }[] = [];
  for (let col = 0; col < cols; col++) {
    let top = -1;
    let covered = false;
    for (let r = 0; r < rows; r++) {
      if (board[r][col]) { if (top < 0) top = r; }
      else if (top >= 0) {
        holes.push({ r, c: col });
        if (!covered) { covers.push({ r: top, c: col }); covered = true; }
      }
    }
    heights.push(top < 0 ? 0 : rows - top);
  }
  let bump = 0;
  for (let i = 0; i < cols - 1; i++) bump += Math.abs(heights[i] - heights[i + 1]);
  return { rows, cols, heights, holes, covers, peak: Math.max(0, ...heights), agg: heights.reduce((a, b) => a + b, 0), bump };
}

export type PlayerCtx = {
  item: ReplayIndexItem; frame: Frame | null; idx: number; count: number; ended: boolean;
  markers: number[]; seek: (i: number) => void;
};

function Lane({
  item, frame, ended, pieceCap, overlay, idx, methodLabel, first, onToggle, playing, label, stage,
}: {
  item: ReplayIndexItem; frame: Frame | null; ended: boolean; pieceCap?: number; overlay?: ReactNode;
  idx: number; methodLabel: string; first: boolean; onToggle: () => void; playing: boolean; label: string; stage?: Stage | null;
}) {
  const reduce = useReducedMotion();
  const info = useMemo(() => (frame ? analyze(frame.board) : null), [frame]);
  const totalLines = stage ? stage.lines : item.lines ?? 0;
  const totalPieces = stage ? stage.pieces : item.pieces ?? 0;
  const done = frame ? frame.piece : idx; // frames can skip pieces (long game), so read the piece off the frame
  const capped = pieceCap !== undefined && totalPieces >= pieceCap;
  const rows = [
    { name: "Height", short: "Hgt", v: info?.agg ?? 0, cap: CAP.height, color: "var(--p-j)" },
    { name: "Holes", short: "Holes", v: info?.holes.length ?? 0, cap: CAP.holes, color: "var(--p-z)" },
    { name: "Bumps", short: "Bump", v: info?.bump ?? 0, cap: CAP.bump, color: "var(--p-l)" },
  ];
  return (
    <div className={c.lane}>
      <p className={c.laneHead}>
        <b>{SHORT[item.label] ?? item.label}</b>
        <span>{methodLabel}</span>
      </p>
      <div
        className={c.screen}
        role="button"
        tabIndex={first ? 0 : -1}
        aria-label={`${label}. ${frame ? `${frame.lines} lines after ${done} pieces.` : "Loading."} ${playing ? "Press to pause." : "Press to play."}`}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onToggle(); } }}
      >
        <div className={c.boardBox}>
          <BoardCanvas board={frame?.board ?? null} label={`Tetris board, ${item.title}`} />
          {overlay}
          <motion.div
            className={c.dim}
            initial={false}
            animate={{ opacity: ended ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 0.5 }}
            aria-hidden="true"
          />
          <motion.div
            className={c.over}
            initial={false}
            animate={ended ? { opacity: 1, transform: "translateY(0px) scale(1)" } : { opacity: 0, transform: "translateY(12px) scale(0.96)" }}
            transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.5, bounce: 0.25 }}
            aria-hidden={!ended}
          >
            <span className={c.overTitle}>{capped ? `Stopped at ${totalPieces} pieces` : "Game over"}</span>
            <span className={c.overNums}>{totalLines} lines, {totalPieces} pieces</span>
          </motion.div>
        </div>
      </div>
      <div className={c.foot}>
        <p className={c.linesRow}>
          <span className={c.linesNum}><AnimatedNumber value={frame?.lines ?? 0} /></span>
          <span className={c.linesOf}>of {totalLines} lines, {totalPieces} pieces</span>
        </p>
        <ul className={c.bars} aria-label="Board features of the current frame">
          {rows.map((r) => (
            <li key={r.name} className={c.bar} aria-label={`${r.name}: ${r.v}`}>
              <span aria-hidden="true"><span className={c.full}>{r.name}</span><span className={c.compact}>{r.short}</span></span>
              <b><AnimatedNumber value={r.v} /></b>
              <span className="bar-track on-well"><SpringBar ratio={r.v / r.cap} color={r.color} /></span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Time-lapse readout: which checkpoint is playing, plus an 11-tick strip (one tick per checkpoint).
function TimelapseSide({ title, stage, stages }: { title: string; stage: Stage; stages: Stage[] }) {
  const at = stages.indexOf(stage);
  return (
    <div className={c.total}>
      <p className={c.totalTitle}>{title}</p>
      <p className={c.lapseNow} aria-live="off">
        Training <b>{stage.pct}%</b> <i>&middot;</i> episode <b>{stage.episode}</b>
      </p>
      <div className={c.strip} role="img" aria-label={`Checkpoint ${at + 1} of ${stages.length}`}>
        {stages.map((st, i) => (
          <span key={st.pct} className={c.tick} data-state={i < at ? "done" : i === at ? "now" : "next"} />
        ))}
      </div>
      <p className={c.stripEnds} aria-hidden="true"><span>0%</span><span>100%</span></p>
    </div>
  );
}

// Replay player: tabs, optional race mode (two boards at once), play/pause, speed, scrubber.
// Keyboard: Space play/pause, arrows step, Home/End on the slider. Board size is reserved.
export function ReplayPlayer({
  items, methodLabels, showTabs = true, idPrefix, pieceCap, allowRace = false, holeMarkers = false,
  renderSide, renderOverlay, sideBelow = false,
}: {
  items: ReplayIndexItem[];
  methodLabels: Record<string, string>;
  showTabs?: boolean;
  idPrefix: string;
  pieceCap?: number;
  allowRace?: boolean;
  holeMarkers?: boolean;
  renderSide?: (ctx: PlayerCtx) => ReactNode;
  renderOverlay?: (ctx: { frame: Frame | null }) => ReactNode;
  sideBelow?: boolean;
}) {
  const [tab, setTab] = useState(items[0]?.label ?? "");
  const [race, setRace] = useState(false);
  const [speed, setSpeed] = useState("2");
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { amount: 0.25 });

  const item = items.find((i) => i.label === tab) ?? items[0];
  const isLapse = item.label === "timelapse";
  const rival = allowRace && !isLapse && item.label !== "long_1000"
    ? items.find((i) => i.label === (item.label === "final" ? "other_final" : "final")) ?? null
    : null;
  const rightItem = race && rival ? rival : null;

  const stateL = useReplay(item.file);
  const stateR = useReplay(rightItem?.file ?? null);
  const framesL = stateL.status === "ready" ? stateL.replay.frames : null;
  const stages = stateL.status === "ready" && isLapse ? stateL.replay.stages ?? null : null;
  const framesR = rightItem && stateR.status === "ready" ? stateR.replay.frames : null;
  const ready = !!framesL && (!rightItem || !!framesR);
  const count = Math.max(framesL?.length ?? 0, framesR?.length ?? 0);
  const player = usePlayer(count, Number(speed), false, inView);
  const { setIdx, setPlaying } = player;

  // Start (or restart) when what we are showing changes.
  const key = `${item.file}|${rightItem?.file ?? ""}`;
  const [started, setStarted] = useState("");
  useEffect(() => {
    if (!ready || started === key) return;
    setStarted(key); // eslint-disable-line react-hooks/set-state-in-effect -- one-shot restart when the replay changes
    setIdx(reduced ? count - 1 : 0);
    setPlaying(!reduced);
  }, [ready, started, key, reduced, count, setIdx, setPlaying]);
  const live = ready && started === key;

  const frameAt = (fr: Frame[] | null) => (live && fr ? fr[Math.min(player.idx, fr.length - 1)] : null);
  const frameL = frameAt(framesL);
  const frameR = frameAt(framesR);
  const stage = live && stages ? stages.find((st) => player.idx >= st.start && player.idx <= st.end) ?? stages[stages.length - 1] : null;

  const markers = useMemo(() => {
    if (!holeMarkers || !framesL) return [];
    const out: number[] = [];
    let prev = 0;
    framesL.forEach((f, i) => {
      const h = analyze(f.board).holes.length;
      if (h > prev) out.push(i);
      prev = h;
    });
    return out;
  }, [holeMarkers, framesL]);

  const seek = (i: number) => { setPlaying(false); setIdx(i); };
  const onRace = (on: boolean) => { setRace(on); setSpeed(on ? "4" : "2"); };
  const onTab = (v: string) => { setTab(v); if (!race) setSpeed(v === "timelapse" ? "4" : "2"); };

  const onKeyPlayer = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    const role = t.getAttribute("role");
    if (role === "slider" || role === "tab") return;
    if (e.key === " " && t.tagName !== "BUTTON") {
      e.preventDefault();
      player.toggle();
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && live) {
      e.preventDefault();
      seek(Math.min(count - 1, Math.max(0, player.idx + (e.key === "ArrowRight" ? 1 : -1))));
    }
  };

  const endedL = !stages && !!frameL && player.idx >= (framesL?.length ?? 1) - 1 && (framesL?.length ?? 0) > 1;
  const endedR = !!frameR && player.idx >= (framesR?.length ?? 1) - 1 && (framesR?.length ?? 0) > 1;
  const ctx: PlayerCtx = { item, frame: frameL, idx: player.idx, count, ended: endedL, markers, seek };
  const lapseNow = stage && stages ? { stage, stages } : null;
  const mode = rightItem ? "race" : "single";
  const rivalName = rival ? SHORT[rival.label] : "";

  return (
    <div className={c.player} data-mode={mode} data-tabs={showTabs && items.length > 1} data-below={sideBelow} onKeyDown={onKeyPlayer} ref={root}>
      {showTabs && items.length > 1 && (
        <div className={c.top}>
          <div className={c.tabs}>
            <SegmentedControl
              label="Choose a replay"
              role="tablist"
              tone="deep"
              value={tab}
              onChange={onTab}
              options={items.map((it) => ({ value: it.label, label: SHORT[it.label] ?? it.label }))}
            />
          </div>
          {allowRace && rival && (
            <Toggle tone="deep" label={`Race it against ${rivalName}`} checked={race} onChange={onRace} />
          )}
        </div>
      )}

      <div
        className={c.stage}
        data-mode={mode}
        data-below={sideBelow}
        role={showTabs ? "tabpanel" : "group"}
        id={`${idPrefix}-panel`}
        aria-label={race ? `${SHORT[item.label]} against ${rivalName}` : item.title}
      >
        <Lane
          item={item} frame={frameL} ended={endedL} pieceCap={pieceCap} idx={player.idx} first stage={stage}
          overlay={renderOverlay?.({ frame: frameL })}
          methodLabel={methodLabels[item.method] ?? item.method}
          onToggle={player.toggle} playing={player.playing} label={item.title}
        />
        {rightItem && (
          <Lane
            item={rightItem} frame={frameR} ended={endedR} pieceCap={pieceCap} idx={player.idx} first={false}
            methodLabel={methodLabels[rightItem.method] ?? rightItem.method}
            onToggle={player.toggle} playing={player.playing} label={rightItem.title}
          />
        )}
        <div className={c.side}>
          {renderSide ? renderSide(ctx) : lapseNow ? (
            <TimelapseSide title={item.title} stage={lapseNow.stage} stages={lapseNow.stages} />
          ) : (
            <>
              {(rightItem ? [item, rightItem] : [item]).map((it) => (
                <div key={it.label} className={c.total}>
                  <p className={c.totalTitle}>{it.title}</p>
                  {rightItem && <p className={c.totalNums}><b>{it.lines ?? 0}</b> lines <i>in</i> <b>{it.pieces ?? 0}</b> pieces</p>}
                </div>
              ))}
              <p className={c.tip}>{rightItem ? "Same rules, different brains. Both start together." : isLapse ? "One agent, saved at eleven points in training. Each plays one game." : "Tap the board to pause."}</p>
            </>
          )}
        </div>
      </div>

      <div className={c.rail}>
        <div className={c.controls}>
          <button
            type="button"
            className={c.play}
            onClick={player.toggle}
            disabled={!live}
            aria-label={player.playing ? "Pause" : endedL && !rightItem ? "Replay" : "Play"}
          >
            <PlayIcon playing={player.playing} />
          </button>
          <SegmentedControl
            label="Speed"
            role="tablist"
            tone="deep"
            value={speed}
            onChange={setSpeed}
            options={["1", "2", "4", "8"].map((v) => ({ value: v, label: `${v}\u00d7` }))}
          />
        </div>
        <Scrubber
          value={live ? player.idx : 0}
          max={Math.max(0, count - 1)}
          onChange={seek}
          label="Position in the game"
          valueText={stage ? `Training ${stage.pct}%, episode ${stage.episode}, piece ${frameL?.piece ?? 0}` : `Piece ${frameL?.piece ?? player.idx} of ${item.pieces ?? Math.max(0, count - 1)}`}
          bubble={live ? (stage ? `${stage.pct}% \u00b7 piece ${frameL?.piece ?? 0}` : `piece ${frameL?.piece ?? player.idx}`) : "loading"}
          markers={markers}
          disabled={!live}
        />
        <p className={c.hint} aria-live="polite">
          {stateL.status === "error" || stateR.status === "error"
            ? "This replay could not be loaded."
            : reduced && !player.playing
              ? "Autoplay is off (reduced motion). Press play."
              : <>Space play/pause &middot; &larr; &rarr; step{markers.length > 0 && <> &middot; <i className={c.swatch} />new hole</>}</>}
        </p>
      </div>
    </div>
  );
}
