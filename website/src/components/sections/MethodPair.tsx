"use client";

import { useState, type ReactNode } from "react";
import { SegmentedControl } from "../ui/SegmentedControl";
import s from "./Methods.module.css";

/** Two method columns. Desktop: side by side. Phones: an A | B switch shows one at a time. */
export function MethodPair({ a, b }: { a: ReactNode; b: ReactNode }) {
  const [k, setK] = useState<"a" | "b">("a");
  return (
    <div className={s.pair}>
      <div className={s.pairSwitch}>
        <SegmentedControl label="Method" value={k} onChange={setK}
          options={[{ value: "a", label: "A: weights" }, { value: "b", label: "B: table" }]} />
      </div>
      <div className={s.two}>
        <div className={s.slot} data-on={k === "a"}>{a}</div>
        <div className={s.slot} data-on={k === "b"}>{b}</div>
      </div>
    </div>
  );
}
