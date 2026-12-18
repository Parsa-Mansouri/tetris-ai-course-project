import type { Baseline, Series } from "@/lib/types";
import { colorFor } from "@/lib/format";

// Plain SVG line chart: mean line + shaded +-1 std band, dashed baselines.
// It is a server component: the SVG is built at build time, no chart library.
const W = 420, H = 300;
const M = { l: 46, r: 12, t: 12, b: 46 };

// Pick "nice" tick values (1, 2, 5 times a power of ten).
function niceTicks(max: number, count = 5): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

export function LineChart({
  series, baselines = [], xLabel = "Training episode", yLabel, ariaLabel, yLog = false, band = true, ids,
}: {
  series: Series[];
  baselines?: Baseline[];
  xLabel?: string;
  yLabel: string;
  ariaLabel: string;
  yLog?: boolean; // not used for now, kept simple
  band?: boolean;
  ids?: string[]; // keys used for colour (defaults to series keys)
}) {
  void yLog;
  const valid = series.filter((s) => s.episodes.length > 1 && s.mean.length === s.episodes.length);
  if (valid.length === 0) {
    return <p className="empty">No curve data yet.</p>;
  }
  const xMax = Math.max(...valid.map((s) => s.episodes[s.episodes.length - 1]), 1);
  const yTop = Math.max(
    ...valid.flatMap((s) => s.mean.map((m, i) => m + (band ? (s.std[i] ?? 0) : 0))),
    ...baselines.map((b) => b.mean + b.std),
    0.0001,
  );
  const yTicks = niceTicks(yTop);
  const yMax = yTicks[yTicks.length - 1];
  const xTicks = niceTicks(xMax, 4).filter((t) => t <= xMax * 1.001);

  const x = (v: number) => M.l + (v / xMax) * (W - M.l - M.r);
  const y = (v: number) => H - M.b - (Math.max(0, v) / yMax) * (H - M.t - M.b);
  const f = (n: number) => n.toFixed(1);

  const line = (s: Series) => s.episodes.map((e, i) => `${i ? "L" : "M"}${f(x(e))} ${f(y(s.mean[i]))}`).join("");
  const bandPath = (s: Series) => {
    const up = s.episodes.map((e, i) => `${i ? "L" : "M"}${f(x(e))} ${f(y(s.mean[i] + (s.std[i] ?? 0)))}`).join("");
    const down = s.episodes.map((e, i) => `L${f(x(e))} ${f(y(s.mean[i] - (s.std[i] ?? 0)))}`).reverse().join("");
    return `${up}${down}Z`;
  };

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="chart-svg">
        {/* grid and y axis */}
        {yTicks.map((t) => (
          <g key={`y${t}`}>
            <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className="chart-tick">{t}</text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={`x${t}`} x={x(t)} y={H - M.b + 18} textAnchor="middle" className="chart-tick">{t}</text>
        ))}
        <line x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} className="chart-axis" />
        <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" className="chart-label">{xLabel}</text>
        <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" className="chart-label">{yLabel}</text>

        {/* baselines: dashed horizontal lines */}
        {baselines.map((b, i) => (
          <line key={b.key} x1={M.l} x2={W - M.r} y1={y(b.mean)} y2={y(b.mean)}
            stroke={b.key === "random" ? "#5A6080" : "#0B8F63"} strokeWidth={2} strokeDasharray="6 5"
            data-i={i} />
        ))}

        {/* bands first, then lines on top */}
        {band && valid.map((s, i) => (
          <path key={`b${s.key}`} d={bandPath(s)} fill={colorFor(ids?.[i] ?? s.key, i)} opacity={0.16} />
        ))}
        {valid.map((s, i) => (
          <path key={`l${s.key}`} d={line(s)} fill="none" stroke={colorFor(ids?.[i] ?? s.key, i)}
            strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
        ))}
      </svg>
      <ul className="legend">
        {valid.map((s, i) => (
          <li key={s.key}>
            <span className="swatch" style={{ background: colorFor(ids?.[i] ?? s.key, i) }} />
            {s.label}
          </li>
        ))}
        {baselines.map((b) => (
          <li key={b.key}>
            <span className="swatch dashed" style={{ borderColor: b.key === "random" ? "#5A6080" : "#0B8F63" }} />
            {b.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}
