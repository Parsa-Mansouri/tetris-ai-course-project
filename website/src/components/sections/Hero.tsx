"use client";

import { HeroReplay } from "../HeroReplay";
import { Button, CodeIcon, DocIcon } from "../ui/Button";
import { Tetromino } from "../ui/Tetromino";
import { EASE_OUT, SPRING, motion, useReducedMotion } from "../ui/motion";
import { REPO, REPORT, TEAM } from "@/lib/links";
import { pm } from "@/lib/format";
import type { ReplayIndexItem, Summary } from "@/lib/types";
import s from "./Hero.module.css";

// Title + the live replay, above the fold. Seven pieces drop in; tap one and it hops.
export function Hero({ summary, replays }: { summary: Summary | null; replays: ReplayIndexItem[] | null }) {
  const reduce = useReducedMotion();
  const finalItem = replays?.find((r) => r.label === "final") ?? null;
  const best = summary?.methods.find((m) => m.key === summary.best_method) ?? null;
  const random = summary?.methods.find((m) => m.key === "random") ?? null;
  const rise = (d: number) =>
    reduce ? { initial: false as const, animate: { opacity: 1, transform: "translateY(0px)" }, transition: { duration: 0 } } : { initial: { opacity: 0, transform: "translateY(14px)" }, animate: { opacity: 1, transform: "translateY(0px)" }, transition: { duration: 0.6, ease: EASE_OUT, delay: d } };

  return (
    <header className={s.hero}>
      <div className={`wrap ${s.grid}`}>
        <div className={s.title}>
          <div className={s.pieces}>
            {[1, 2, 3, 4, 5, 6, 7].map((k, i) => (
              <motion.span
                key={k}
                className={s.piece}
                aria-hidden="true"
                initial={reduce ? false : { opacity: 0, transform: "translateY(-28px)" }}
                animate={{ opacity: 1, transform: "translateY(0px)" }}
                whileHover={reduce ? undefined : { transform: "translateY(-6px) rotate(-6deg)" }}
                whileTap={reduce ? undefined : { transform: "translateY(-12px) rotate(90deg)" }}
                transition={reduce ? { duration: 0 } : { ...SPRING.playful, delay: 0.08 * i }}
              >
                <Tetromino kind={k} size={k === 1 ? 28 : 22} />
              </motion.span>
            ))}
          </div>
          <motion.h1 className={s.h1} {...rise(0.1)}>Teaching a computer to play Tetris</motion.h1>
          <motion.p className={s.sub} {...rise(0.25)}>It learns from the score alone. Go on, poke it.</motion.p>
          <motion.p className={s.authors} {...rise(0.35)}>
            {TEAM.map((t, i) => (
              <span key={t.name} className={s.name}>{t.name}{i < TEAM.length - 1 && <span className={s.dot} aria-hidden="true">,</span>}</span>
            ))}
          </motion.p>
          <motion.p className={`${s.affil} mono`} {...rise(0.4)}>CMP4501 · Group 3 · Bahçeşehir University</motion.p>
          <motion.div className={s.actions} {...rise(0.45)}>
            <Button href={REPORT} icon={DocIcon}>Report</Button>
            <Button href={REPO} variant="outline" icon={CodeIcon}>Code</Button>
          </motion.div>
        </div>

        <motion.div {...rise(0.3)}>
          <HeroReplay
            file={finalItem?.file ?? null}
            label="Final agent, one test game on a loop."
            footer={best ? (
              <p className={s.foot}>
                Best agent: <b>{best.final_lines_mean.toFixed(1)}</b> lines per game. Random play: <b>{random ? pm(random.final_lines_mean, random.final_lines_std) : "n/a"}</b>.
              </p>
            ) : null}
          />
        </motion.div>
      </div>
    </header>
  );
}
