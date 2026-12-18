"use client";

import { useEffect, useRef, useState } from "react";
import { BoardCanvas } from "./BoardCanvas";
import { Scrubber } from "./Scrubber";
import { usePlayer, usePrefersReducedMotion, useReplay } from "@/lib/replay";
import type { ReplayIndexItem } from "@/lib/types";

const SPEEDS = [0.5, 1, 2, 4, 8];
const SHORT: Record<string, string> = {
  early: "Early", middle: "Middle", final: "Final", other_final: "Other method", failure: "Failure",
};

export function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  ) : (
    // the triangle is shifted right a little so it looks optically centred
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M8.5 5.2v13.6a1 1 0 0 0 1.5.9l10.6-6.8a1 1 0 0 0 0-1.8L10 4.3a1 1 0 0 0-1.5.9z" fill="currentColor" />
    </svg>
  );
}

// Replay player: tabs (optional), play/pause, speed, scrubber, keyboard accessible.
export function ReplayPlayer({
  items, methodLabels, showTabs = true, idPrefix,
}: {
  items: ReplayIndexItem[];
  methodLabels: Record<string, string>;
  showTabs?: boolean;
  idPrefix: string;
}) {
  const [tab, setTab] = useState(0);
  const [speed, setSpeed] = useState(2);
  const reduced = usePrefersReducedMotion();
  const item = items[tab] ?? items[0];
  const state = useReplay(item.file);
  const frames = state.status === "ready" ? state.replay.frames : null;
  const count = frames?.length ?? 0;
  const player = usePlayer(count, speed, false);
  const { setIdx, setPlaying } = player;
  const startedFor = useRef<string | null>(null);

  // When a replay finishes loading, start at frame 0 (autoplay only if motion is allowed).
  useEffect(() => {
    if (state.status !== "ready") { startedFor.current = null; return; }
    const id = item.file;
    if (startedFor.current === id) return;
    startedFor.current = id;
    setIdx(reduced ? state.replay.frames.length - 1 : 0);
    setPlaying(!reduced);
  }, [state, item.file, reduced, setIdx, setPlaying]);

  const frame = frames ? frames[Math.min(player.idx, count - 1)] : null;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % items.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + items.length) % items.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = items.length - 1;
    else return;
    e.preventDefault();
    setTab(n);
    tabRefs.current[n]?.focus();
  };

  const onKeyPlayer = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.getAttribute("role") === "slider") return;
    if (e.key === " " && e.target instanceof HTMLElement && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      player.toggle();
    }
  };

  return (
    <div className="player" onKeyDown={onKeyPlayer}>
      {showTabs && (
        <div className="tabs" role="tablist" aria-label="Choose a replay">
          {items.map((it, i) => (
            <button
              key={it.label}
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              id={`${idPrefix}-tab-${it.label}`}
              aria-selected={i === tab}
              aria-controls={`${idPrefix}-panel`}
              tabIndex={i === tab ? 0 : -1}
              className="tab"
              onClick={() => setTab(i)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {SHORT[it.label] ?? it.label}
            </button>
          ))}
        </div>
      )}

      <div
        className="player-body"
        role={showTabs ? "tabpanel" : "group"}
        id={`${idPrefix}-panel`}
        aria-labelledby={showTabs ? `${idPrefix}-tab-${item.label}` : undefined}
        aria-label={showTabs ? undefined : item.title}
      >
        <div className="screen">
          <BoardCanvas
            board={frame?.board ?? null}
            label={`Tetris board, ${item.title}. ${frame ? `${frame.lines} lines after ${frame.piece} pieces.` : "Loading."}`}
          />
        </div>

        <div className="player-side">
          <h3 className="player-title">{item.title}</h3>
          <p className="player-method">{methodLabels[item.method] ?? item.method}</p>

          <dl className="readouts">
            <div>
              <dt>Lines</dt>
              <dd className="pixel">{frame?.lines ?? 0}</dd>
            </div>
            <div>
              <dt>Pieces</dt>
              <dd className="pixel">{frame?.piece ?? 0}</dd>
            </div>
          </dl>
          <p className="player-total">
            This game: {item.lines} lines in {item.pieces} pieces.
          </p>

          <div className="controls">
            <button
              type="button"
              className="btn-round"
              onClick={player.toggle}
              disabled={!frames}
              aria-label={player.playing ? "Pause" : "Play"}
            >
              <PlayIcon playing={player.playing} />
            </button>
            <div className="speed" role="group" aria-label="Speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  aria-pressed={speed === s}
                  onClick={() => setSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
          <Scrubber
            value={player.idx}
            max={Math.max(0, count - 1)}
            onChange={(v) => { setPlaying(false); setIdx(v); }}
            label="Position in the game"
            valueText={`Piece ${frame?.piece ?? 0} of ${Math.max(0, count - 1)}`}
            disabled={!frames}
          />
          <p className="status" aria-live="polite">
            {state.status === "loading" && "Loading replay..."}
            {state.status === "error" && "This replay could not be loaded."}
            {state.status === "ready" && (reduced && !player.playing ? "Autoplay is off (reduced motion). Press play." : " ")}
          </p>
        </div>
      </div>
    </div>
  );
}
