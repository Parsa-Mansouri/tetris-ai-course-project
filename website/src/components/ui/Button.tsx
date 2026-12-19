import type { ReactNode } from "react";
import s from "./Button.module.css";

// Solid link button. "primary" = ink filled, "outline" = outlined. 44px+ target, no shadows.
export function Button({
  href, variant = "primary", icon, children,
}: { href: string; variant?: "primary" | "outline"; icon?: ReactNode; children: ReactNode }) {
  return (
    <a className={`${s.btn} ${variant === "primary" ? s.primary : s.outline}`} href={href}>
      {icon && <span className={s.icon} aria-hidden="true">{icon}</span>}
      {children}
    </a>
  );
}

export const DocIcon = (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 2.5h7l3.5 3.5v11a1 1 0 0 1-1 1h-9.5a1 1 0 0 1-1-1v-13.5a1 1 0 0 1 1-1z" /><path d="M12 2.5V6h3.5M7 10h6M7 13.2h6" />
  </svg>
);
export const CodeIcon = (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7.5 6 3.5 10l4 4M12.5 6l4 4-4 4" />
  </svg>
);
