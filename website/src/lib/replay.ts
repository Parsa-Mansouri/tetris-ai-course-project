"use client";

import { useEffect, useRef, useState } from "react";
import { BASE } from "./format";
import type { Replay } from "./types";

// Replay files are fetched once and cached (hero and player share "final").
const cache = new Map<string, Promise<Replay>>();

export function fetchReplay(file: string): Promise<Replay> {
  let p = cache.get(file);
  if (!p) {
    p = fetch(`${BASE}/data/replays/${file}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<Replay>;
    });
    p.catch(() => cache.delete(file)); // allow a retry later
    cache.set(file, p);
  }
  return p;
}

export type ReplayState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; replay: Replay };

export function useReplay(file: string | null): ReplayState {
  const [state, setState] = useState<{ file: string | null; res: ReplayState }>({
    file: null,
    res: { status: "loading" },
  });
  useEffect(() => {
    if (!file) return;
    let alive = true;
    fetchReplay(file)
      .then((replay) => alive && setState({ file, res: { status: "ready", replay } }))
      .catch(() => alive && setState({ file, res: { status: "error" } }));
    return () => { alive = false; };
  }, [file]);
  // While a new file loads, show "loading" instead of the old replay.
  return state.file === file ? state.res : { status: "loading" };
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return reduced;
}

const PLACEMENTS_PER_SECOND = 5; // speed 1x

// Plays frames 0..count-1. Uses requestAnimationFrame and a time accumulator.
export function usePlayer(count: number, speed: number, loop: boolean, active = true) {
  const [idx, setIdxState] = useState(0);
  const [playing, setPlaying] = useState(false);
  const idxRef = useRef(0);
  const setIdx = (n: number) => {
    const v = Math.max(0, Math.min(count - 1, Math.round(n)));
    idxRef.current = v;
    setIdxState(v);
  };

  useEffect(() => {
    if (!playing || !active || count < 2) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hold = 0; // pause at the end of a looping replay
    const tick = (t: number) => {
      const dt = Math.min(0.25, (t - last) / 1000);
      last = t;
      if (hold > 0) {
        hold -= dt;
        if (hold <= 0) { idxRef.current = 0; setIdxState(0); }
      } else {
        acc += dt * PLACEMENTS_PER_SECOND * speed;
        const steps = Math.floor(acc);
        if (steps > 0) {
          acc -= steps;
          const next = idxRef.current + steps;
          if (next >= count - 1) {
            idxRef.current = count - 1;
            setIdxState(count - 1);
            if (loop) hold = 1.6; else setPlaying(false);
          } else {
            idxRef.current = next;
            setIdxState(next);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, active, count, speed, loop]);

  const toggle = () => {
    if (!playing && idxRef.current >= count - 1) setIdx(0); // replay from the start
    setPlaying((p) => !p);
  };
  return { idx, setIdx, playing, setPlaying, toggle };
}
