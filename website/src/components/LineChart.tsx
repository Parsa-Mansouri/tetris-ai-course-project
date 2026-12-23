"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Baseline, Series } from "@/lib/types";
import { colorFor, SERIES_COLORS } from "@/lib/format";
import { Toggle } from "./ui/Toggle";
import s from "./LineChart.module.css";

// Interactive SVG line chart.
// - Legend chips double as the readout: they show each series' value at the crosshair (or its last value).
//   mode "toggle": a chip switches its series on/off. mode "focus": a chip highlights one series, the rest dim.
// - Pointer/touch/arrow keys move a crosshair. Readout lives in the fixed-size chips, so nothing shifts.
// - Mean line draws in on first view; std band fades in. Renders its final state on the server and
//   under reduced motion.
const BASE_COLOR: Record<string, string> = { random: "oklch(0.46 0.02 265)", heuristic: "oklch(0.47 0.11 165)" };
const baseColor = (k: string) => BASE_COLOR[k] ?? "oklch(0.46 0.02 265)";

function niceTicks(max: number, count = 5): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

const short = (l: string) => l.replace(/\s*\(.*\)\s*$/, "");
const cardAbbr = (z: { key: string; label: string }) => /_main$/.test(z.key) ? "Main run" : (z.label.includes(",") ? z.label.split(",").slice(1).join(",").replace(/\s*\(.*\)\s*$/, "").trim() : abbr(z.label));
const abbr = (l: string) => { const w = short(l).replace(/^Approximate\b/i, "Approx."); return w.split(/\s+/).slice(0, 2).join(" ").replace(/[\s,;:-]+$/, "").replace(/-learning$/i, "").replace(/[\s,;:-]+$/, ""); };
const nearest = (arr: number[], v: number) => {
  let lo = 0, hi = arr.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= v) lo = m; else hi = m; }
  return Math.abs(arr[lo] - v) <= Math.abs(arr[hi] - v) ? lo : hi;
};

export function LineChart({
  series, baselines = [], xLabel = "Training episode", yLabel, ariaLabel, ids, compact = false,
  mode = "toggle", toggles = false, initialBand = true, hint = true, fill = false,
}: {
  series: Series[];
  baselines?: Baseline[];
  xLabel?: string;
  yLabel: string;
  ariaLabel: string;
  yLog?: boolean;
  band?: boolean;
  ids?: string[];
  compact?: boolean;
  mode?: "toggle" | "focus";
  toggles?: boolean;
  initialBand?: boolean;
  hint?: boolean;
  fill?: boolean; // grow to the height its parent gives it (cards in a row)
}) {
  const ref = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [state, setState] = useState<"final" | "armed" | "in">("final");
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [focus, setFocus] = useState<string | null>(null);
  const [bandOn, setBandOn] = useState(initialBand);
  const [baseOn, setBaseOn] = useState(true);
  const [width, setWidth] = useState<number | null>(null);
  const [boxH, setBoxH] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null); // episode value under the crosshair

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.85 && r.bottom > 0) return;
    setState("armed");
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setState("in"); io.disconnect(); }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { setWidth(e.contentRect.width); setBoxH(e.contentRect.height); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const valid = series.filter((x) => x.episodes.length > 1 && x.mean.length === x.episodes.length);
  const W = Math.max(240, Math.round(width ?? (compact ? 320 : 560)));
  const baseH = Math.round(Math.min(compact ? 230 : 360, Math.max(190, W * (compact ? 0.62 : 0.58))));
  const H = fill && boxH ? Math.round(boxH) : baseH; // box has min-height baseH, so H >= baseH and matches the box exactly
  const fs = compact ? 11 : 12;
  const M = { l: compact ? 30 : 36, r: 8, t: 10, b: compact ? 36 : 40 };

  const xMax = Math.max(...valid.map((x) => x.episodes[x.episodes.length - 1]), 1);
  const yTop = Math.max(
    ...valid.flatMap((x) => x.mean.map((m, i) => m + (x.std[i] ?? 0))),
    ...baselines.map((b) => b.mean + b.std),
    0.0001,
  );
  const yTicks = niceTicks(yTop, compact ? 4 : 5);
  const yMax = yTicks[yTicks.length - 1];
  const xTicks = niceTicks(xMax, compact ? 3 : 4).filter((t) => t <= xMax * 1.001);
  const x = (v: number) => M.l + (v / xMax) * (W - M.l - M.r);
  const y = (v: number) => H - M.b - (Math.max(0, v) / yMax) * (H - M.t - M.b);
  const f = (n: number) => n.toFixed(1);

  const toEpisode = useCallback((clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    const e = ((vx - M.l) / (W - M.l - M.r)) * xMax;
    return Math.max(0, Math.min(xMax, e));
  }, [W, xMax, M.l, M.r]);

  if (valid.length === 0) return <p className="empty">No curve data yet.</p>;

  const onPointer = (e: PointerEvent) => setCursor(toEpisode(e.clientX));
  const onKey = (e: KeyboardEvent) => {
    const base = valid[0].episodes;
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (e.key === "Escape") { setCursor(null); return; }
    if (!d) return;
    e.preventDefault();
    const i = cursor === null ? (d > 0 ? 0 : base.length - 1) : Math.max(0, Math.min(base.length - 1, nearest(base, cursor) + d));
    setCursor(base[i]);
  };

  const dimmed = (key: string) => (mode === "focus" ? focus !== null && focus !== key : !!off[key]);
  const hidden = (key: string) => (mode === "toggle" && !!off[key]);
  const line = (z: Series) => z.episodes.map((e, i) => `${i ? "L" : "M"}${f(x(e))} ${f(y(z.mean[i]))}`).join("");
  const bandPath = (z: Series) => {
    const up = z.episodes.map((e, i) => `${i ? "L" : "M"}${f(x(e))} ${f(y(z.mean[i] + (z.std[i] ?? 0)))}`).join("");
    const down = z.episodes.map((e, i) => `L${f(x(e))} ${f(y(z.mean[i] - (z.std[i] ?? 0)))}`).reverse().join("");
    return `${up}${down}Z`;
  };
  const minEnd = Math.min(...valid.map((z) => z.mean[z.mean.length - 1]));
  const right = (b: Baseline) => b.mean < minEnd * 0.5;
  // Two baselines closer than 15px would collide: the lower one's label moves to the opposite side, level with the upper label.
  const sortedBase = [...baselines].sort((a, b) => b.mean - a.mean);
  const labelPos = (b: Baseline) => {
    const i = sortedBase.indexOf(b);
    const up = i > 0 ? sortedBase[i - 1] : null;
    const clash = up !== null && Math.abs(y(up.mean) - y(b.mean)) < 15;
    const atRight = clash ? !right(up) : right(b);
    return { atRight, ty: (clash ? y(up.mean) : y(b.mean)) - 5 };
  };

  // In a card (fill), every series gets its own colour: main runs keep their fixed one, the rest take the next unused.
  const cardColors: string[] = [];
  if (fill) {
    const used = new Set<string>();
    valid.forEach((z) => { if (/^[AB]_main/.test(z.key)) { const c = colorFor(z.key, 0); cardColors[valid.indexOf(z)] = c; used.add(c); } });
    valid.forEach((z, i) => {
      if (cardColors[i]) return;
      const pool = SERIES_COLORS.slice(2);
      const c = pool.find((x) => !used.has(x)) ?? pool[i % pool.length];
      cardColors[i] = c; used.add(c);
    });
  }
  const col = (z: Series, i: number) => (fill ? cardColors[i] : colorFor(ids?.[i] ?? z.key, i));
  const valueAt = (z: Series) => {
    const i = cursor === null ? z.episodes.length - 1 : nearest(z.episodes, cursor);
    return z.mean[i];
  };
  const curEp = cursor === null ? null : valid[0].episodes[nearest(valid[0].episodes, cursor)];
  const chipClick = (k: string) => {
    if (mode === "focus") setFocus((p) => (p === k ? null : k));
    else setOff((p) => ({ ...p, [k]: !p[k] }));
  };

  return (
    <figure ref={ref} className={`${s.chart} ${fill ? s.fillChart : ""} ${compact ? s.compact : ""} ${state === "armed" ? s.armed : state === "in" ? s.in : ""}`}>
      <div className={s.legend} role="group" aria-label={mode === "focus" ? "Highlight a run" : "Show or hide a method"}>
        {valid.map((z, i) => {
          const pressed = mode === "focus" ? focus === z.key : !off[z.key];
          return (
            <button key={z.key} type="button" className={s.chip} aria-pressed={pressed} data-ghost={dimmed(z.key)}
              onClick={() => chipClick(z.key)} style={{ ["--c" as string]: col(z, i) }}>
              <span className={s.swatch} aria-hidden="true" />
              <span className={s.chipLabel}><span className={s.full}>{short(z.label)}</span><span className={s.abbr}>{fill ? cardAbbr(z) : abbr(z.label)}</span></span>
              <span className={s.chipVal}>{valueAt(z).toFixed(valueAt(z) < 10 ? 2 : 1)}</span>
            </button>
          );
        })}
      </div>

      <p className={s.yLabel} aria-hidden="true">
        {yLabel}
        <span className={s.at}>{curEp === null ? "" : `at episode ${curEp}`}</span>
      </p>

      <div ref={plotRef} className={`${s.plot} ${fill ? s.fill : ""}`} style={fill ? { minHeight: baseH } : undefined} tabIndex={0} role="group" aria-label={`${ariaLabel}. Left and right arrow keys move a marker.`}
        onKeyDown={onKey} onBlur={() => setCursor(null)}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className={s.svg} fontSize={fs}
          onPointerDown={onPointer} onPointerMove={onPointer} onPointerLeave={(e) => { if (e.pointerType === "mouse") setCursor(null); }}>
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} className={s.grid} />
              <text x={M.l - 7} y={y(t) + 4} textAnchor="end" className={s.tick}>{t}</text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={`x${t}`} x={x(t)} y={H - M.b + 17} textAnchor={t === 0 ? "start" : t >= xMax * 0.999 ? "end" : "middle"} className={s.tick}>{t}</text>
          ))}
          <line x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} className={s.axis} />
          <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" className={s.axisLabel}>{xLabel}</text>

          {baselines.map((b) => (
            <g key={b.key} className={s.dash} data-off={!baseOn}>
              <line x1={M.l} x2={W - M.r} y1={y(b.mean)} y2={y(b.mean)} stroke={baseColor(b.key)} strokeWidth={1.4} strokeDasharray="5 4" />
              <text x={labelPos(b).atRight ? W - M.r - 2 : M.l + 4} y={labelPos(b).ty} textAnchor={labelPos(b).atRight ? "end" : "start"} fill={baseColor(b.key)} className={s.baseLabel}>{short(b.label)}</text>
            </g>
          ))}

          {valid.map((z, i) => (
            <path key={`b${z.key}`} d={bandPath(z)} fill={col(z, i)} className={s.band}
              data-off={!bandOn || hidden(z.key)} data-dim={dimmed(z.key)} />
          ))}
          {valid.map((z, i) => (
            <path key={`l${z.key}`} d={line(z)} pathLength={1} stroke={col(z, i)}
              strokeWidth={compact ? 1.8 : 2.2} className={s.line} data-off={hidden(z.key)} data-dim={dimmed(z.key)} />
          ))}

          {curEp !== null && (
            <g className={s.cross} style={{ transform: `translateX(${f(x(curEp))}px)` }}>
              <line x1={0} x2={0} y1={M.t} y2={y(0)} />
              {valid.map((z, i) => {
                const k = nearest(z.episodes, curEp);
                return hidden(z.key) ? null : (
                  <circle key={z.key} cx={0} cy={y(z.mean[k])} r={4.2} fill={col(z, i)} stroke="var(--paper-2)" strokeWidth={2} opacity={dimmed(z.key) ? 0.3 : 1} />
                );
              })}
            </g>
          )}
        </svg>
      </div>
      {(hint || toggles) && (
        <div className={s.foot}>
          {hint && <p className={s.hint} aria-hidden="true">{cursor === null ? "Drag across the chart to read it." : "\u00a0"}</p>}
          {toggles && (
            <div className={s.toggles}>
              <Toggle label="±1 std band" checked={bandOn} onChange={setBandOn} />
              {baselines.length > 0 && <Toggle label="Baselines" checked={baseOn} onChange={setBaseOn} />}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
