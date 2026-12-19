"use client";

// Shared animation helpers (Motion, import from "motion/react").
// Rules: animate transform + opacity only, use the full `transform` string for hardware
// acceleration, and give every animation a calm final-state fallback under reduced motion.
import {
  animate, motion, useInView, useMotionValue, useReducedMotion as useMotionReducedMotion, useSpring, useTransform,
  type HTMLMotionProps, type Transition,
} from "motion/react";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

export { motion, useInView, useMotionValue, useSpring, useTransform, animate };

/**
 * Hydration-safe reduced-motion hook: false on the server and during hydration, then the real
 * preference after mount (Motion's own hook can return true on the first client render).
 */
const noopSubscribe = () => () => {};
export function useReducedMotion(): boolean {
  const real = useMotionReducedMotion();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return mounted && !!real;
}

/** Strong ease-out for entrances (matches --ease-out in globals.css). */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Spring presets. SNAPPY = UI feedback, SOFT = values that glide (bars, counters), PLAYFUL = a little bounce. */
export const SPRING: Record<"snappy" | "soft" | "playful", Transition> = {
  snappy: { type: "spring", duration: 0.35, bounce: 0.12 },
  soft: { type: "spring", duration: 0.6, bounce: 0 },
  playful: { type: "spring", duration: 0.55, bounce: 0.3 },
};

/**
 * Reveal: fades and lifts a block in the first time it scrolls into view.
 * `delay` (seconds) for manual stagger. Reduced motion: renders in its final state.
 */
export function Reveal({
  children, delay = 0, y = 16, as = "div", className, ...rest
}: { children: ReactNode; delay?: number; y?: number; as?: "div" | "li" | "section" | "p" | "figure"; className?: string } & Omit<HTMLMotionProps<"div">, "children" | "className">) {
  const reduce = useReducedMotion();
  const Tag = motion[as] as typeof motion.div;
  if (reduce) return <Tag className={className} {...rest} initial={false} animate={{ opacity: 1, transform: "translateY(0px)" }} transition={{ duration: 0 }}>{children}</Tag>;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, transform: `translateY(${y}px)` }}
      whileInView={{ opacity: 1, transform: "translateY(0px)" }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ duration: 0.55, ease: EASE_OUT, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * Stagger: wrap children; each direct child that is a <StaggerItem> reveals 55 ms after the previous.
 * Usage: <Stagger className={s.grid}><StaggerItem>..</StaggerItem>...</Stagger>
 */
const container = { hidden: {}, show: { transition: { staggerChildren: 0.055, delayChildren: 0.05 } } };
const item = {
  hidden: { opacity: 0, transform: "translateY(14px)" },
  show: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0.5, ease: EASE_OUT } },
};
const itemStatic = { hidden: { opacity: 1, transform: "translateY(0px)" }, show: { opacity: 1, transform: "translateY(0px)", transition: { duration: 0 } } };
export function Stagger({ children, className, as = "div" }: { children: ReactNode; className?: string; as?: "div" | "ul" | "ol" }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] as typeof motion.div;
  if (reduce) return <Tag className={className} variants={container} initial={false} animate="show" transition={{ duration: 0 }}>{children}</Tag>;
  return (
    <Tag className={className} variants={container} initial="hidden" whileInView="show" viewport={{ once: true, margin: "0px 0px -8% 0px" }}>
      {children}
    </Tag>
  );
}
export function StaggerItem({ children, className, as = "div" }: { children: ReactNode; className?: string; as?: "div" | "li" }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] as typeof motion.div;
  if (reduce) return <Tag className={className} variants={itemStatic}>{children}</Tag>;
  return <Tag className={className} variants={item}>{children}</Tag>;
}

/**
 * AnimatedNumber: springs towards `value` whenever it changes (tabular digits, no layout shift
 * because the element has a min width via `ch`). Reduced motion: jumps.
 */
export function AnimatedNumber({ value, digits = 0, className }: { value: number; digits?: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const write = (v: number) => { el.textContent = v.toFixed(digits); };
    if (reduce) { mv.set(value); write(value); return; }
    const unsub = mv.on("change", write);
    const c = animate(mv, value, { type: "spring", duration: 0.5, bounce: 0 });
    return () => { unsub(); c.stop(); };
  }, [value, digits, reduce, mv]);
  return <span ref={ref} className={className}>{value.toFixed(digits)}</span>;
}

/**
 * SpringBar: a horizontal bar whose fill springs to `ratio` (0..1). Uses scaleX (transform only).
 * Parent must give it a track (see ui/Bar styles in globals.css: .bar-track / .bar-fill).
 */
export function SpringBar({ ratio, color, className }: { ratio: number; color: string; className?: string }) {
  const reduce = useReducedMotion();
  const r = Math.max(0, Math.min(1, ratio));
  return (
    <motion.div
      className={className ?? "bar-fill"}
      style={{ background: color, transformOrigin: "0 50%" }}
      initial={false}
      animate={{ transform: `scaleX(${r})` }}
      transition={reduce ? { duration: 0 } : SPRING.soft}
    />
  );
}
