import type { ReactNode } from "react";
import s from "./Figure.module.css";

// A figure well with a small mono caption: "Figure 2. ..."
export function Figure({ n, caption, children, bare = false }: { n: number; caption: ReactNode; children: ReactNode; bare?: boolean }) {
  return (
    <figure className={s.figure}>
      <div className={bare ? undefined : s.well}>{children}</div>
      <figcaption className={s.cap}><span className={s.n}>Figure {n}.</span> {caption}</figcaption>
    </figure>
  );
}
