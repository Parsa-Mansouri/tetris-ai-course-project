import type { ReactNode } from "react";
import s from "./Table.module.css";

// Booktabs table: top rule, header rule, bottom rule. Scrolls sideways inside its well, never truncates.
export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.well} tabIndex={0} role="region" aria-label={label}>
      <table className={s.table}>{children}</table>
    </div>
  );
}
