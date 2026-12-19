import type { ReactNode } from "react";
import { Tetromino } from "./Tetromino";

// Canonical numbering by section id: unique and consistent whatever `num` a caller passes.
const NUMBER: Record<string, number> = { problem: 1, mdp: 2, methods: 3, watch: 4, results: 5, design: 6, fail: 7, team: 8 };

// A numbered section: a tiny tetromino glyph (colour cycles with the number) + mono number + title.
// tone "deep" = solid ink surface (used for the replay players).
export function Section({
  id, num: numProp, title, tone = "paper", children,
}: {
  id: string;
  num?: number;
  title: string;
  tone?: "paper" | "deep" | "well";
  children: ReactNode;
}) {
  const num = NUMBER[id] ?? numProp ?? 0;
  const cls = tone === "paper" ? "section" : `section ${tone}`;
  return (
    <section className={cls} aria-labelledby={id}>
      <div className="wrap">
        <h2 id={id} className="h2">
          <span className="h2-num" aria-hidden="true"><Tetromino kind={num} size={20} /><span>{String(num).padStart(2, "0")}</span></span>
          <span>{title}</span>
        </h2>
        {children}
      </div>
    </section>
  );
}
