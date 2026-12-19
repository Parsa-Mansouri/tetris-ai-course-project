"use client";

import s from "./Toggle.module.css";

// Custom switch (role="switch"). <Toggle label="Show band" checked={b} onChange={setB} />
export function Toggle({ label, checked, onChange, tone = "paper" }: { label: string; checked: boolean; onChange: (v: boolean) => void; tone?: "paper" | "deep" }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={`${s.root} ${tone === "deep" ? s.deep : ""}`} onClick={() => onChange(!checked)}>
      <span className={s.track}><span className={s.knob} /></span>
      <span>{label}</span>
    </button>
  );
}
