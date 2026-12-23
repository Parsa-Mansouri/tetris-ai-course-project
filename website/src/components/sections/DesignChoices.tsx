import { Section } from "../ui/Section";
import { Missing } from "../ui/Missing";
import { Stagger, StaggerItem } from "../ui/motion";
import { LineChart } from "../LineChart";
import type { Experiment, FinalRun, Experiments as ExperimentsData, Series } from "@/lib/types";
import s from "./DesignChoices.module.css";

// Each experiment shown as the question it answers. Falls back to the title from the data.
const QUESTION: Record<string, string> = {
  reward_shaping: "Does reward shaping help?",
  eps_decay: "How slowly should exploring fade?",
  bins: "How many bins are enough?",
  explore_fn: "Can a curiosity bonus beat random moves?",
};

// Final level of a curve: its last point, the same number the chip above the chart shows.
function tail(s: Series): number {
  return s.mean[s.mean.length - 1] ?? 0;
}

const cap = (t: string | null) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const f1 = (x: number) => x.toFixed(x < 10 ? 2 : 1);

// Used only when the data file carries no written finding. Numbers are the greedy-evaluation means
// (the same as the Results table), not the end of the training curve, so the page shows one number per run.
function derivedFinding(e: Experiment): string | null {
  const [main, ...rest] = e.series;
  if (!main || rest.length === 0) return null;
  const evalOf = (x: Series) => e.final.find((f) => f.key === x.key)?.final_lines_mean ?? tail(x);
  const m = evalOf(main);
  const best = rest.map((r) => ({ r, v: evalOf(r) })).sort((a, b) => b.v - a.v)[0];
  const tie = Math.abs(best.v - m) <= 0.1 * Math.max(Math.abs(m), Math.abs(best.v), 0.05);
  const name = (x: Series) => (x.label.includes(",") ? x.label.split(",").slice(1).join(",").trim() : "the main run");
  const unit = "lines per game (greedy test games, mean over seeds)";
  if (tie) return `No clear difference: ${f1(m)} vs ${f1(best.v)} ${unit}.`;
  return best.v > m
    ? `${name(best.r)} ends higher: ${f1(best.v)} vs ${f1(m)} ${unit} for ${name(main)}.`
    : `${name(main)} ends higher: ${f1(m)} vs ${f1(best.v)} ${unit} for ${name(best.r)}.`;
}

// Readable name from a sweep key: A_sweep_a0.01 -> "α = 0.01", A_sweep_g0.99 -> "γ = 0.99".
function sweepName(k: string): string {
  const m = k.match(/_([ag])(\d*\.?\d+)$/);
  return m ? `${m[1] === "a" ? "α" : "γ"} = ${m[2]}` : k.replace(/^[AB]_/, "").replace(/_/g, " ");
}

function sweepFinding(groups: { sym: string; runs: FinalRun[] }[]): string {
  const parts = groups.filter((g) => g.runs.length > 1).map((g) => {
    const sorted = [...g.runs].sort((a, b) => b.final_lines_mean - a.final_lines_mean);
    const hi = sorted[0], lo = sorted[sorted.length - 1];
    const spread = hi.final_lines_mean - lo.final_lines_mean;
    return spread <= 0.1 * Math.max(hi.final_lines_mean, 0.05)
      ? `${g.sym} barely matters (${lo.final_lines_mean.toFixed(1)} to ${hi.final_lines_mean.toFixed(1)} lines)`
      : `${sweepName(hi.key)} reaches ${hi.final_lines_mean.toFixed(1)} lines but ${sweepName(lo.key)} only ${lo.final_lines_mean.toFixed(1)}`;
  });
  return parts.length ? `${parts.join("; ")}.` : "";
}

function SweepBars({ runs }: { runs: FinalRun[] }) {
  const max = Math.max(...runs.map((r) => r.final_lines_mean + r.final_lines_std), 0.0001);
  const groups = ["a", "g"].map((c) => ({
    sym: c === "a" ? "α" : "γ",
    runs: runs.filter((r) => new RegExp(`_${c}\\d`).test(r.key)),
  })).filter((g) => g.runs.length > 0);
  const other = runs.filter((r) => !groups.some((g) => g.runs.includes(r)));
  if (other.length) groups.push({ sym: "", runs: other });
  const seeds = Math.max(...runs.map((r) => r.n_seeds));
  return (
    <>
      <div className={s.sweep} role="group" aria-label="Final lines per game for each sweep setting, mean plus or minus standard deviation">
        {groups.map((g, gi) => (
          <div key={gi} className={s.sweepGroup}>
            {g.runs.map((r) => (
              <div key={r.key} className={s.sweepRow}>
                <span className={s.sweepLabel}>{sweepName(r.key)}</span>
                <span className={s.sweepTrack}>
                  <span className={s.sweepBar} style={{ width: `${(r.final_lines_mean / max) * 100}%` }} />
                  <span className={s.sweepErr} style={{ left: `${(Math.max(0, r.final_lines_mean - r.final_lines_std) / max) * 100}%`, width: `${((Math.min(max, r.final_lines_mean + r.final_lines_std) - Math.max(0, r.final_lines_mean - r.final_lines_std)) / max) * 100}%` }} />
                </span>
                <span className={s.sweepVal}>{r.final_lines_mean.toFixed(1)}<span className={s.sweepStd}> ± {r.final_lines_std.toFixed(1)}</span></span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className={s.sweepNote}>Final lines per game, mean ± std over {seeds} seeds.</p>
      <p className={s.finding}>{sweepFinding(groups)}</p>
    </>
  );
}

export function Experiments({ data }: { data: ExperimentsData | null }) {
  const list = (data?.experiments ?? []).filter((e) => e.key !== "main" && (e.series.length > 0 || e.final.length > 0));
  return (
    <Section id="design" num={6} title="Design choices">
      {list.length === 0 ? <Missing what="The experiments" /> : (
        <Stagger as="ul" className={s.row}>
          {list.map((e) => (
            <StaggerItem as="li" key={e.key} className={`${s.item} ${e.series.length === 0 ? s.wide : ""}`}>
              <article className={s.card}>
                <h3 className={s.title}>{QUESTION[e.key] ?? e.title}</h3>
                <p className={s.factor}><code>{e.factor}</code></p>
                {e.series.length === 0 ? <SweepBars runs={e.final} /> : (<>
                <LineChart
                  compact
                  fill
                  mode="focus"
                  initialBand={false}
                  hint={false}
                  series={e.key === "explore_fn" ? [...e.series].reverse() : e.series}
                  yLabel="Lines per game"
                  ariaLabel={`Learning curves for the experiment: ${e.title}`}
                />
                <p className={s.finding}>{cap(e.finding ?? derivedFinding(e))} <span className={s.note}>Chart values: end of the training curve (moving average, includes random exploration). Values in the text: greedy test games, as in the report.</span></p>
                </>)}
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </Section>
  );
}
