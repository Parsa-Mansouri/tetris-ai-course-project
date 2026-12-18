"use client";

import { useEffect, useRef, useState } from "react";
import { BoardCanvas } from "./BoardCanvas";
import { PlayIcon } from "./ReplayPlayer";
import { usePlayer, usePrefersReducedMotion, useReplay } from "@/lib/replay";

// The "it plays" moment: the final agent, looping, with a lines counter.
export function HeroReplay({ file, caption }: { file: string | null; caption: string }) {
  const state = useReplay(file);
  const reduced = usePrefersReducedMotion();
  const frames = state.status === "ready" ? state.replay.frames : null;
  const count = frames?.length ?? 0;

  // Only animate while the board is on screen.
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const player = usePlayer(count, 2, true, visible);
  const { setIdx, setPlaying } = player;
  const started = useRef(false);
  useEffect(() => {
    if (state.status !== "ready" || started.current) return;
    started.current = true;
    setIdx(reduced ? state.replay.frames.length - 1 : 0);
    setPlaying(!reduced);
  }, [state, reduced, setIdx, setPlaying]);

  const frame = frames ? frames[Math.min(player.idx, count - 1)] : null;

  return (
    <figure className="hero-machine" ref={wrap}>
      <div className="cabinet">
        <div className="cabinet-top">
          <span className="cabinet-name">Tetris RL</span>
          <button
            type="button"
            className="btn-mini"
            onClick={player.toggle}
            disabled={!frames}
            aria-label={player.playing ? "Pause the demo" : "Play the demo"}
          >
            <PlayIcon playing={player.playing} />
          </button>
        </div>
        <div className="screen">
          <BoardCanvas
            board={frame?.board ?? null}
            label={`The trained agent playing Tetris. ${frame?.lines ?? 0} lines cleared.`}
          />
        </div>
        <div className="cabinet-score" aria-live="off">
          <span className="score-label">Lines</span>
          <span className="pixel score-value">{frame?.lines ?? 0}</span>
        </div>
      </div>
      <figcaption>
        {state.status === "error" ? "The demo replay could not be loaded." : caption}
      </figcaption>
    </figure>
  );
}
