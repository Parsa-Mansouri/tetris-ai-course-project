import { Section } from "../ui/Section";
import { Missing } from "../ui/Missing";
import { Table } from "../ui/Table";
import { CountUp } from "../ui/CountUp";
import { Disclosure } from "../ui/Disclosure";
import { Reveal } from "../ui/motion";
import { LineChart } from "../LineChart";
import { num, pm } from "@/lib/format";
import type { Curves, Summary } from "@/lib/types";
import s from "./Results.module.css";

export function Results({ summary, curves }: { summary: Summary | null; curves: Curves | null }) {
  const best = summary?.methods.find((m) => m.key === summary.best_method);
  const random = summary?.methods.find((m) => m.key === "random");
  return (
    <Section id="results" num={5} title="Results">
      {summary && best && (
        <Reveal className={s.headline}>
          <span className={s.big}>
            <CountUp value={best.final_lines_mean} digits={1} />
            <span className={s.bigUnit}>lines per game</span>
          </span>
          <p className={s.sentence}>
            {best.label}, <span className={s.nw}>{pm(best.final_lines_mean, best.final_lines_std)}</span> over {summary.n_seeds} seeds
            {random && <>. Random play: <span className={s.nw}>{num(random.final_lines_mean)}</span></>}.
          </p>
        </Reveal>
      )}

      {curves ? (
        <Reveal className={s.chartWell}>
          <LineChart
            toggles
            series={curves.series}
            baselines={curves.baselines}
            yLabel="Lines per game"
            ariaLabel="Learning curves: lines cleared against training episode for both methods, with baselines"
          />
          <p className={s.chartNote}>Training games (with exploration), moving average over {curves.ma_window} episodes, mean ± std over {summary?.n_seeds ?? "all"} seeds. The table below scores the greedy policy instead.</p>
        </Reveal>
      ) : <Missing what="The learning curves" />}

      <div className={s.tableWrap}>
        {summary ? (
          <>
            <Table label="Results table">
              <thead>
                <tr>
                  <th scope="col">Agent</th>
                  <th scope="col">Lines</th>
                  <th scope="col">Pieces</th>
                  <th scope="col" className={s.wrapTh}>Episodes to threshold</th>
                  <th scope="col">Minutes</th>
                </tr>
              </thead>
              <tbody>
                {summary.methods.map((m) => (
                  <tr key={m.key} className={m.key === summary.best_method ? "best" : undefined}>
                    <th scope="row">{m.label}</th>
                    <td data-l="Lines">{pm(m.final_lines_mean, m.final_lines_std)}</td>
                    <td data-l="Pieces">{pm(m.final_pieces_mean, m.final_pieces_std, 0)}</td>
                    <td data-l="Episodes">{m.episodes_to_threshold_mean === null ? "n/a" : pm(m.episodes_to_threshold_mean, m.episodes_to_threshold_std, 0)}</td>
                    <td data-l="Minutes">{num(m.train_minutes_mean, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Disclosure summary="How we measured">
              <p className={s.tableCap}>
                Mean ± std over {summary.n_seeds} seeds. Each seed is tested with greedy play (no random moves) on {summary.eval_episodes} games;
                a game stops at {summary.piece_cap} pieces. Curves are a moving average over {curves?.ma_window ?? summary.ma_window} episodes.
                Threshold: {summary.threshold_rule}.
              </p>
            </Disclosure>
          </>
        ) : <Missing what="The results table" />}
      </div>
    </Section>
  );
}
