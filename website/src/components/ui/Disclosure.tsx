"use client";

import { useId, useState, type ReactNode } from "react";
import s from "./Disclosure.module.css";

// Progressive disclosure: custom, keyboard and screen-reader accessible.
// The panel animates with grid rows (interruptible CSS transition, no JS timing).
export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={s.root} data-open={open}>
      <button type="button" className={s.trigger} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <svg className={s.chev} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {summary}
      </button>
      <div className={s.panel} id={id} role="region" aria-label={summary} inert={!open}>
        <div className={s.inner}>{children}</div>
      </div>
    </div>
  );
}
