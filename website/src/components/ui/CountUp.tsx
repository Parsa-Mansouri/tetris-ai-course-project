"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/replay";

// Counts from 0 to `value` the first time it is on screen. Reduced motion: final value at once.
// The final value is in the server HTML, so without JS the number is already correct.
export function CountUp({ value, digits = 1, delay = 0 }: { value: number; digits?: number; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(value);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || done.current || typeof IntersectionObserver === "undefined") return;
    let raf = 0;
    let timer = 0;
    setShown(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || done.current) return;
      done.current = true;
      io.disconnect();
      timer = window.setTimeout(() => {
        const t0 = performance.now();
        const tick = (t: number) => {
          const p = Math.min(1, (t - t0) / 1100);
          setShown(value * (1 - Math.pow(1 - p, 4)));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }, delay);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [reduced, value, delay]);

  return <span ref={ref}>{(reduced ? value : shown).toFixed(digits)}</span>;
}
