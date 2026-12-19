"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { motion, SPRING, useReducedMotion } from "./motion";
import s from "./SegmentedControl.module.css";

export type Segment<T extends string> = { value: T; label: string };

// Custom radio-group tabs with a sliding thumb (transform only, shared layout).
// <SegmentedControl label="Speed" value={v} onChange={setV} options={[{value:"1",label:"1x"},...]} />
// tone="deep" for dark sections. Arrow keys move selection. 44px targets.
export function SegmentedControl<T extends string>({
  label, value, onChange, options, tone = "paper", role = "radiogroup",
}: {
  label: string; value: T; onChange: (v: T) => void; options: Segment<T>[];
  tone?: "paper" | "deep"; role?: "radiogroup" | "tablist";
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = options.findIndex((o) => o.value === value);
  const isTabs = role === "tablist";

  const onKey = (e: KeyboardEvent) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (idx + d + options.length) % options.length;
    onChange(options[n].value);
    refs.current[n]?.focus();
  };

  return (
    <div className={`${s.root} ${tone === "deep" ? s.deep : ""}`} role={role} aria-label={label} onKeyDown={onKey}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role={isTabs ? "tab" : "radio"}
            aria-checked={isTabs ? undefined : on}
            aria-selected={isTabs ? on : undefined}
            tabIndex={on ? 0 : -1}
            className={s.seg}
            data-on={on}
            onClick={() => onChange(o.value)}
          >
            {on && <motion.span layoutId={`seg-${id}`} className={s.thumb} transition={reduce ? { duration: 0 } : SPRING.snappy} />}
            <span className={s.text}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
