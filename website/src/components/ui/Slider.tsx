"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import s from "./Slider.module.css";

// Custom accessible slider (role="slider"). Drag, tap the track, or use arrow/Home/End/PageUp/PageDown keys.
// <Slider label="Learning rate" value={a} onChange={setA} min={0} max={1} step={0.05} format={(v)=>v.toFixed(2)} />
// The fill/thumb move with transform only. 44px touch target. tone="deep" for dark sections.
export function Slider({
  label, value, onChange, min = 0, max = 1, step = 0.01, format, tone = "paper", color,
}: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number;
  format?: (v: number) => string; tone?: "paper" | "deep"; color?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const frac = (value - min) / (max - min);
  const fromX = (x: number) => {
    const r = track.current!.getBoundingClientRect();
    onChange(clamp(min + ((x - r.left) / r.width) * (max - min)));
  };
  const down = (e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setDrag(true); fromX(e.clientX); };
  const move = (e: PointerEvent) => { if (drag) fromX(e.clientX); };
  const key = (e: KeyboardEvent) => {
    const big = (max - min) / 10;
    const map: Record<string, number> = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
    if (e.key === "Home") onChange(min);
    else if (e.key === "End") onChange(max);
    else if (map[e.key] !== undefined) onChange(clamp(value + map[e.key]));
    else return;
    e.preventDefault();
  };
  const shown = format ? format(value) : String(value);
  return (
    <div className={`${s.root} ${tone === "deep" ? s.deep : ""}`} style={color ? ({ "--sl": color } as React.CSSProperties) : undefined}>
      <div className={s.head}><span>{label}</span><b className="mono">{shown}</b></div>
      <div className={s.hit} onPointerDown={down} onPointerMove={move} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
        <div ref={track} className={s.track}>
          <div className={s.fill} style={{ transform: `scaleX(${frac})` }} />
          <div className={s.thumbWrap} style={{ left: `${frac * 100}%` }}>
            <div
              className={s.thumb} data-drag={drag} role="slider" tabIndex={0} aria-label={label}
              aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={shown} onKeyDown={key}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
