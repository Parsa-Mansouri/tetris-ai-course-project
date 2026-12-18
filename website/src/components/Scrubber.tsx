"use client";

import { useRef } from "react";

// A custom slider (no browser <input type="range">). Pointer and keyboard work.
export function Scrubber({
  value, max, onChange, label, valueText, disabled,
}: {
  value: number; max: number; onChange: (v: number) => void;
  label: string; valueText: string; disabled?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pct = max > 0 ? (value / max) * 100 : 0;

  const fromPointer = (clientX: number) => {
    const el = track.current;
    if (!el || max <= 0) return;
    const rect = el.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onChange(Math.round(f * max));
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
      className="scrubber"
      data-disabled={disabled || undefined}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e.clientX);
      }}
    >
      <div ref={track} className="scrubber-track">
        <div className="scrubber-fill" style={{ width: `${pct}%` }} />
        <div
          className="scrubber-thumb"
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
