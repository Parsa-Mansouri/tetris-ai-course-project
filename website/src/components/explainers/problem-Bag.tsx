"use client";

import { useState } from "react";
import { LayoutGroup } from "motion/react";
import { Tetromino } from "../ui/Tetromino";
import { motion, SPRING, useReducedMotion } from "../ui/motion";
import s from "./problem.module.css";

const START = [3, 1, 6, 2, 7, 4, 5];
const shuffle = (a: number[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

// A 7-bag you can deal from. Face-down tiles fly to the second row and flip open.
export function Bag() {
  const reduce = useReducedMotion();
  const [order, setOrder] = useState(START);
  const [dealt, setDealt] = useState(0);
  const spring = reduce ? { duration: 0 } : SPRING.playful;

  const deal = () => {
    if (dealt >= 7) { setOrder(shuffle(order)); setDealt(0); return; }
    setDealt(dealt + 1);
  };
  const again = () => { setOrder(shuffle(order)); setDealt(0); };

  const kinds = order; // kinds[i] is the i-th piece out of the bag
  return (
    <div className={s.viz}>
      <LayoutGroup>
        <p className={s.slotHead}>In the bag</p>
        <div className={s.slotRow}>
          {kinds.map((k, i) => (
            <div className={s.slotCell} key={k}>
              {i >= dealt && (
                <motion.div layoutId={`bag-${k}`} className={s.tile} transition={spring} aria-hidden="true">?</motion.div>
              )}
            </div>
          ))}
        </div>
        <p className={s.slotHead}>Dealt, in order</p>
        <div className={s.slotRow}>
          {Array.from({ length: 7 }, (_, i) => {
            const k = kinds[i];
            return (
              <div className={s.slotCell} key={i}>
                <div className={s.slotBg} />
                {i < dealt && (
                  <motion.div layoutId={`bag-${k}`} className={`${s.tile} ${s.open}`} transition={spring}>
                    <Tetromino kind={k} size={24} />
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>
      </LayoutGroup>
      <div className={s.row}>
        <button type="button" className={s.btn} onClick={deal}>{dealt >= 7 ? "Refill the bag" : "Deal next"}</button>
        <button type="button" className={`${s.btn} ${s.ghost}`} onClick={again}>Reshuffle</button>
      </div>
      <p className={s.count} aria-live="polite">{dealt} of 7 dealt. Every shape comes once per bag.</p>
    </div>
  );
}
