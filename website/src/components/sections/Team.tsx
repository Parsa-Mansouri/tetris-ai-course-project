"use client";

import { useRef, useState } from "react";
import { Section } from "../ui/Section";
import { Button, CodeIcon, DocIcon } from "../ui/Button";
import { Stagger, StaggerItem, motion, useReducedMotion, SPRING } from "../ui/motion";
import { GYM, REPO, REPORT, TEAM, UNI } from "@/lib/links";
import s from "./Team.module.css";

// Each member = one tetromino-coloured block. Hover (mouse) or tap/Enter flips it to show the contribution.
const COLORS = ["var(--p-i)", "var(--p-o)", "var(--p-s)"];
// Big piece silhouette (I, O, S) drawn in the corner of each block.
const SHAPES: [number, number][][] = [
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[1, 0], [2, 0], [0, 1], [1, 1]],
];

function Silhouette({ cells }: { cells: [number, number][] }) {
  return (
    <svg className={s.shape} viewBox="0 0 4 2" aria-hidden="true">
      {cells.map(([x, y]) => <rect key={`${x}${y}`} x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} rx={0.12} />)}
    </svg>
  );
}

function Block({ name, no, contribution, color, cells }: { name: string; no: string; contribution: string; color: string; cells: [number, number][] }) {
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const touch = useRef(false);
  return (
    <button
      type="button"
      className={s.block}
      aria-pressed={flipped}
      aria-label={`${name}, ${no}. Contribution: ${contribution}`}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setFlipped(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setFlipped(false); }}
      onPointerDown={(e) => { touch.current = e.pointerType !== "mouse"; }}
      onClick={(e) => { if (touch.current || e.detail === 0) setFlipped((f) => !f); touch.current = false; }}
    >
      <motion.span
        className={s.inner}
        initial={false}
        animate={reduce ? { transform: "rotateY(0deg)" } : { transform: `rotateY(${flipped ? 180 : 0}deg)` }}
        transition={reduce ? { duration: 0 } : SPRING.playful}
      >
        <span className={`${s.face} ${s.front}`} style={{ background: color, opacity: reduce && flipped ? 0 : 1 }}>
          <Silhouette cells={cells} />
          <span className={s.name}>{name}</span>
          <span className={s.no}>{no}</span>
        </span>
        <span className={`${s.face} ${s.back}`} style={reduce ? { opacity: flipped ? 1 : 0, transform: "none" } : undefined}>
          <span className={s.k}>Contribution</span>
          <span className={s.v}>{contribution}</span>
        </span>
      </motion.span>
    </button>
  );
}

export function Team() {
  return (
    <Section id="team" num={8} title="Team and links">
      <Stagger as="ul" className={s.blocks}>
        {TEAM.map((t, i) => (
          <StaggerItem as="li" key={t.no}>
            <Block name={t.name} no={t.no} contribution={t.contribution} color={COLORS[i % COLORS.length]} cells={SHAPES[i % SHAPES.length]} />
          </StaggerItem>
        ))}
      </Stagger>
      <div className={s.foot}>
        <div className={s.actions}>
          <Button href={REPORT} icon={DocIcon}>Report</Button>
          <Button href={REPO} variant="outline" icon={CodeIcon}>Code</Button>
        </div>
        <div className={s.meta}>
          <p className={s.small}>
            <a href={GYM}>Tetris Gymnasium</a><a href={UNI}>Bahçeşehir University</a><span>CMP4501, Fall 2026</span>
          </p>
          <p className={s.ai}>
            <strong>AI use:</strong> built with Claude Code (Anthropic), declared in the report; we checked it ourselves.
          </p>
        </div>
      </div>
    </Section>
  );
}
