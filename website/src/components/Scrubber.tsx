"use client";

import { useRef, useState } from "react";
import s from "./Scrubber.module.css";

// A custom slider (no browser <input type="range">). Pointer and keyboard work.
// `markers` are positions (0..max) drawn on the track; a pointer near one snaps to it.
// `bubble` is the always-visible readout above the thumb.
export function Scrubber({
  value, max, onChange, label, valueText, bubble, markers, disabled,
}: {
  value: number; max: number; onChange: (v: number) => void;
  label: string; valueText: string; bubble?: string; markers?: number[]; disabled?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const f = max > 0 ? value / max : 0;
  const pct = f * 100;

  const fromPointer = (clientX: number) => {
    const el = track.current;
    if (!el || max <= 0) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    let v = Math.round(frac * max);
    if (markers?.length) {
      const near = markers.reduce((b, m) => (Math.abs(m - frac * max) < Math.abs(b - frac * max) ? m : b), markers[0]);
      if (Math.abs(near - frac * max) <= Math.max(1, max * 0.02)) v = near;
    }
    onChange(v);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    let next = value;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next += step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next -= step;
    else if (e.key === "PageUp") next += 10;
    else if (e.key === "PageDown") next -= 10;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = max;
    else return;
    e.preventDefault();
    onChange(Math.min(max, Math.max(0, next)));
  };

  return (
    <div
      className={s.scrubber}
      data-disabled={disabled || undefined}
      data-drag={drag}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        fromPointer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e.clientX);
      }}
      onPointerUp={() => setDrag(false)}
      onPointerCancel={() => setDrag(false)}
    >
      {bubble && (
        <span className={s.bubble} aria-hidden="true" style={{ left: `clamp(4.4rem, calc(10px + (100% - 20px) * ${f}), calc(100% - 4.4rem))` }}>
          {bubble}
        </span>
      )}
      <div ref={track} className={s.track}>
        <div className={s.fill} style={{ transform: `scaleX(${f})` }} />
        {markers?.map((m) => (
          <span key={m} className={s.marker} style={{ left: `${max > 0 ? (m / max) * 100 : 0}%` }} aria-hidden="true" />
        ))}
        <div
          className={s.thumb}
          style={{ left: `${pct}%` }}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={valueText}
          aria-disabled={disabled}
          onKeyDown={onKey}
        />
      </div>
    </div>
  );
}
