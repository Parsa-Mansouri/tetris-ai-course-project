import type { ReactNode } from "react";
import { HeroReplay } from "./HeroReplay";
import { ReplayPlayer } from "./ReplayPlayer";
import { ExampleBoard } from "./ExampleBoard";
import { LineChart } from "./LineChart";
import { FailureNotes } from "./FailureNotes";
import { Tex } from "./Math";
import { Tetromino } from "./Tetromino";
import { num, pm } from "@/lib/format";
import type {
  Curves, Epsilon, ExampleBoard as ExampleData, Experiments, ReplayIndexItem, Summary,
} from "@/lib/types";

export const REPO = "https://github.com/Parsa-Mansouri/tetris-ai-course-project";
export const REPORT = `${REPO}#readme`;
const GYM = "https://max-we.github.io/Tetris-Gymnasium/";
const UNI = "https://www.bau.edu.tr/en";

const TEAM = [
  { name: "Parsa Mansouri", no: "2356010" },
  { name: "Mahri Durdyyeva", no: "2354254" },
  { name: "Kadircan Soysal", no: "2101945" },
];

function Missing({ what }: { what: string }) {
  return <p className="empty">{what} is not available yet. It is created by the results pipeline.</p>;
}

function Heading({ id, piece, children }: { id: string; piece: number; children: ReactNode }) {
  return (
    <h2 id={id} className="h2">
      <span className="h2-mark"><Tetromino id={piece} size={7} /></span>
      {children}
    </h2>
  );
}

/* ---------------------------------------------------------------- 1 Hero */
export function Hero({ summary, replays }: { summary: Summary | null; replays: ReplayIndexItem[] | null }) {
  const finalItem = replays?.find((r) => r.label === "final") ?? null;
  const methodLabel = summary?.methods.find((m) => m.key === finalItem?.method)?.label;
  return (
    <header className="hero">
      <div className="wrap hero-grid">
        <div className="hero-text">
          <h1 className="h1">
            <span className="h1-line">Teaching a computer</span>
            <span className="h1-line">to play Tetris</span>
          </h1>
          <p className="hero-lead">
            Two reinforcement learning agents learn the game from scores alone. We compare how they
            learn, test our design choices, and look at where they fail.
          </p>
          <ul className="names" aria-label="Authors">
            {TEAM.map((t) => <li key={t.name}>{t.name}</li>)}
          </ul>
          <p className="course">
            Group 3. CMP4501 Introduction to AI and Expert Systems, Bahçeşehir University, Fall 2026.
          </p>
          <div className="btn-row">
            <a className="btn btn-primary" href={REPORT}>Report</a>
            <a className="btn btn-ghost" href={REPO}>Code</a>
          </div>
        </div>
        <HeroReplay
          file={finalItem?.file ?? null}
          caption={methodLabel ? `${methodLabel}, after full training. One test game, played greedily.` : "The final agent, one test game."}
        />
      </div>
    </header>
  );
}

/* ------------------------------------------------------------ 2 Problem */
export function Problem() {
  return (
    <section className="section" aria-labelledby="problem">
      <div className="wrap">
        <Heading id="problem" piece={3}>The problem in plain words</Heading>
        <p className="lead">
          Pieces fall one at a time. The player turns each piece and drops it in a column. A full row
          disappears and gives points. If the stack reaches the top, the game is over. The agent must
          learn which placements keep the board healthy.
        </p>
        <div className="grid-3">
          <article className="card">
            <h3 className="h3">Too many boards</h3>
            <p>Each of the 200 cells is empty or full. That gives up to 2<sup>200</sup> boards. The agent can never see them all, so it must generalise.</p>
          </article>
          <article className="card">
            <h3 className="h3">Random pieces</h3>
            <p>The next piece is drawn at random from a bag of the 7 shapes. The same move can lead to different futures.</p>
          </article>
          <article className="card">
            <h3 className="h3">Late reward</h3>
            <p>A bad placement leaves a hole. The cost shows up many moves later. The agent must connect a late result to an early choice.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 3 MDP */
export function MdpSection({ summary, example }: { summary: Summary | null; example: ExampleData | null }) {
  const s = summary?.setup;
  const tiles = [
    { sym: "S", name: "States", text: "The 20 by 10 board and the piece that is falling. The agent sees all of it: the game is fully observable." },
    { sym: "A", name: "Actions", text: s ? `Where to put the piece: 10 columns times 4 turns gives ${s.n_actions} placements. Illegal ones are hidden by a mask.` : "Where to put the piece: 10 columns times 4 turns. Illegal ones are hidden by a mask." },
    { sym: "P", name: "Transitions", text: "A drop is exact. The next piece comes from a random 7-bag, so the game is stochastic." },
    { sym: "R", name: "Reward", text: "+1 for each piece placed, +10 times lines squared when rows clear, 0 when the game ends." },
    { sym: "γ", name: "Discount", text: s ? <>γ = {s.gamma}. A reward k steps later counts γ<sup>k</sup> times as much.</> : "How much later rewards count." },
  ];
  return (
    <section className="section band" aria-labelledby="mdp">
      <div className="wrap">
        <Heading id="mdp" piece={6}>From game to MDP</Heading>
        <p className="lead">
          We write Tetris as a Markov decision process (MDP). The five parts are below.
          {summary && <> The game ends when a new piece cannot appear. We also stop a game after {summary.piece_cap} pieces. This stop is a time limit, not a real end, so the agent still learns from the last step.</>}
        </p>
        <ul className="mdp-tiles">
          {tiles.map((t) => (
            <li key={t.sym} className="mdp-tile">
              <span className="mdp-sym" aria-hidden="true">{t.sym}</span>
              <h3 className="h3">{t.name}</h3>
              <p>{t.text}</p>
            </li>
          ))}
        </ul>

        <div className="split">
          <div>
            <h3 className="h3 sub">8 small moves become {s?.n_actions ?? 40} placements</h3>
            <p>
              The game itself has 8 raw moves: left, right, down, two turns, hard drop, swap and no-op.
              One piece needs many of them. We group them: one action means &ldquo;put the piece in
              this column with this turn&rdquo;. The action number is <code>4x + r</code>, with column x and turn r.
            </p>
            <div className="action-grid" role="img" aria-label="Grid of placements: 10 columns by 4 turns">
              {[0, 1, 2, 3].map((r) => (
                <div className="action-row" key={r}>
                  {Array.from({ length: 10 }, (_, x) => <span key={x} className="action-cell" />)}
                </div>
              ))}
            </div>
            <p className="caption">Each square is one placement: 10 columns across, 4 turns down.</p>
          </div>
          <div>
            <h3 className="h3 sub">What the agent looks at</h3>
            <p>
              The agent does not read the whole board. For each placement it looks at the board that would
              result, and at a few numbers about it. Press a feature to see it.
            </p>
            {example ? <ExampleBoard data={example} /> : <Missing what="The example board" />}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- 4 Methods */
function Symbols({ items }: { items: [string, string][] }) {
  return (
    <ul className="symbols">
      {items.map(([k, v]) => <li key={k}><Tex tex={k} /> {v}</li>)}
    </ul>
  );
}

export function Methods({ summary, epsilon }: { summary: Summary | null; epsilon: Epsilon | null }) {
  const s = summary?.setup;
  return (
    <section className="section" aria-labelledby="methods">
      <div className="wrap">
        <Heading id="methods" piece={4}>Two methods, side by side</Heading>
        <p className="lead">
          Both methods are Q-learning from the course. They differ in how they store what they learned.
        </p>
        <div className="grid-2">
          <article className="card method">
            <h3 className="h3">A. Approximate Q-learning</h3>
            <p className="idea">Idea: Q is a weighted sum of a few board features. One weight is shared by all boards.</p>
            <Tex block label="Approximate Q-learning equations" tex={String.raw`\begin{aligned}
Q_w(s,a) &= w_1 f_1(s,a) + \dots + w_n f_n(s,a)\\
\text{difference} &= \big[R(s,a,s') + \gamma \max_{a'} Q_w(s',a')\big] - Q_w(s,a)\\
w_i &\leftarrow w_i + \alpha \cdot \text{difference} \cdot f_i(s,a)
\end{aligned}`} />
            <Symbols items={[
              ["f_i(s,a)", "feature i of the board after placing the piece"],
              ["w_i", "weight of feature i, learned"],
              ["\\alpha", "learning rate"],
            ]} />
            {s && <p className="params">Learning rate α = {s.alpha_A}. Episodes: {s.episodes_A}.</p>}
          </article>
          <article className="card method">
            <h3 className="h3">B. Tabular Q-learning</h3>
            <p className="idea">Idea: cut the board features into bins. Keep one Q value for each bin combination.</p>
            <Tex block label="Tabular Q-learning equations" tex={String.raw`\begin{aligned}
\text{sample} &= R(s,a,s') + \gamma \max_{a'} Q(s',a')\\
Q(s,a) &\leftarrow (1-\alpha)\,Q(s,a) + \alpha \cdot \text{sample}\\
\text{with } Q(s,a) &:= Q\big[\varphi(f(s,a))\big]
\end{aligned}`} />
            <Symbols items={[
              ["\\varphi", "maps the features to a table index (the bins)"],
              ["\\text{sample}", "one estimate of the value from this step"],
              ["\\alpha", "learning rate"],
            ]} />
            {s && <p className="params">Learning rate α = {s.alpha_B}. Episodes: {s.episodes_B}.</p>}
          </article>
        </div>

        <aside className="callout">
          <h3 className="h3">What is different?</h3>
          <p>
            Method A <strong>generalises</strong>. When it learns that holes are bad on one board, the
            weight for holes changes for every board. Method B has a separate cell for each bin
            combination. A cell it has never visited holds no knowledge, and learning in one cell
            does not help the others (Lecture 09, generalising across states).
          </p>
        </aside>

        <div className="grid-2 shared">
          <div className="card">
            <h3 className="h3">Reward shaping</h3>
            <p className="idea">We add a small bonus for fewer holes and a flatter board. This is potential-based shaping (Ng, Harada and Russell, 1999), so the best policy does not change.</p>
            <Tex block label="Reward shaping equations" tex={String.raw`\begin{aligned}
R' &= R + F\\
F(s,a,s') &= \gamma\,\Phi(s') - \Phi(s)\\
\Phi(s) &= -c_h \cdot \text{holes}(s) - c_b \cdot \text{bumpiness}(s)
\end{aligned}`} />
            {s && <p className="params">c<sub>h</sub> = {s.c_holes}, c<sub>b</sub> = {s.c_bump}.</p>}
          </div>
          <div className="card">
            <h3 className="h3">Exploration</h3>
            <p className="idea">With probability ε the agent tries a random placement. ε falls during training.</p>
            <Tex block label="Epsilon schedule" tex={String.raw`\varepsilon_k = \max\big(\varepsilon_{\min},\ \varepsilon_0 \cdot d^{\,k}\big)`} />
            {s && <p className="params">Decay d = {num(s.decay_d_A, 4)} for method A (k = episode).</p>}
            {epsilon && epsilon.series.length > 0 && (
              <LineChart
                series={epsilon.series.map((e) => ({ key: e.key, label: e.label, episodes: e.episodes, mean: e.epsilon, std: e.epsilon.map(() => 0) }))}
                band={false}
                yLabel="Epsilon"
                ariaLabel="Epsilon against training episode for the slow and fast decay settings"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- 5 Watch it learn */
export function WatchSection({ replays, summary }: { replays: ReplayIndexItem[] | null; summary: Summary | null }) {
  const items = (replays ?? []).filter((r) => r.label !== "failure");
  const labels = Object.fromEntries((summary?.methods ?? []).map((m) => [m.key, m.label]));
  return (
    <section className="section band dark-band" aria-labelledby="watch">
      <div className="wrap">
        <Heading id="watch" piece={5}>Watch it learn</Heading>
        <p className="lead">
          The same agent at three moments of training, and the other method at the end. Each replay is one
          greedy test game. Use the tabs, the speed buttons and the slider.
        </p>
        {items.length > 0 ? (
          <ReplayPlayer items={items} methodLabels={labels} idPrefix="watch" />
        ) : <Missing what="The replay list" />}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- 6 Results */
export function Results({ summary, curves }: { summary: Summary | null; curves: Curves | null }) {
  const best = summary?.methods.find((m) => m.key === summary.best_method);
  const random = summary?.methods.find((m) => m.key === "random");
  return (
    <section className="section" aria-labelledby="results">
      <div className="wrap">
        <Heading id="results" piece={2}>Results</Heading>
        {summary && best && (
          <p className="lead">
            The best method, {best.label}, clears <strong>{pm(best.final_lines_mean, best.final_lines_std)} lines</strong> per
            game (mean ± std over {summary.n_seeds} seeds)
            {random && <>. The random agent clears {pm(random.final_lines_mean, random.final_lines_std)}</>}.
          </p>
        )}
        <div className="results-grid">
          <div>
            <h3 className="h3 sub">Learning curves</h3>
            {curves ? (
              <LineChart
                series={curves.series}
                baselines={curves.baselines}
                yLabel="Lines cleared per game"
                ariaLabel="Learning curves: lines cleared against training episode for both methods, with baselines"
              />
            ) : <Missing what="The learning curves" />}
            {curves && (
              <p className="caption">
                Lines cleared per training game, moving average over {curves.ma_window} episodes.
                Line = mean over {summary?.n_seeds ?? "several"} seeds. Shaded band = ±1 standard deviation over seeds.
                Dashed lines = baselines.
              </p>
            )}
          </div>
          <div>
            <h3 className="h3 sub">Final results</h3>
            {summary ? (
              <>
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Results table">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th scope="col">Agent</th>
                        <th scope="col">Lines cleared</th>
                        <th scope="col">Pieces placed</th>
                        <th scope="col">Episodes to threshold</th>
                        <th scope="col">Training minutes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.methods.map((m) => (
                        <tr key={m.key} className={m.key === summary.best_method ? "best" : undefined}>
                          <th scope="row">
                            {m.label}
                            {m.kind === "baseline" && <span className="tag">baseline</span>}
                          </th>
                          <td>{pm(m.final_lines_mean, m.final_lines_std)}</td>
                          <td>{pm(m.final_pieces_mean, m.final_pieces_std, 0)}</td>
                          <td>{m.episodes_to_threshold_mean === null ? "n/a" : pm(m.episodes_to_threshold_mean, m.episodes_to_threshold_std, 0)}</td>
                          <td>{num(m.train_minutes_mean, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="caption">
                  Mean ± standard deviation over {summary.n_seeds} seeds. Each seed is tested with greedy play
                  (no random moves) on {summary.eval_episodes} games; one game stops at {summary.piece_cap} pieces.
                  Threshold: {summary.threshold_rule}.
                </p>
              </>
            ) : <Missing what="The results table" />}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------- 7 Design choices */
export function Experiments({ data }: { data: Experiments | null }) {
  const list = (data?.experiments ?? []).filter((e) => e.key !== "main" && e.series.length > 0);
  return (
    <section className="section band" aria-labelledby="design">
      <div className="wrap">
        <Heading id="design" piece={7}>What our design choices did</Heading>
        <p className="lead">
          We changed one thing at a time and kept the rest the same. Each card shows one change.
        </p>
        {list.length === 0 ? <Missing what="The experiments" /> : (
          <div className="grid-2 cards">
            {list.map((e) => (
              <article key={e.key} className="card exp">
                <h3 className="h3">{e.title}</h3>
                <p className="factor">Changed: <code>{e.factor}</code></p>
                <LineChart
                  series={e.series}
                  yLabel="Lines cleared per game"
                  ariaLabel={`Learning curves for the experiment: ${e.title}`}
                />
                <ul className="finals">
                  {e.final.map((r) => (
                    <li key={r.key}>
                      <span>{r.label ?? r.key}</span>
                      <span className="num">{pm(r.final_lines_mean, r.final_lines_std)}</span>
                    </li>
                  ))}
                </ul>
                <p className="finding">{e.finding ?? "The finding for this experiment has not been written yet."}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 8 Failure */
export function Failure({ replays, summary }: { replays: ReplayIndexItem[] | null; summary: Summary | null }) {
  const item = replays?.find((r) => r.label === "failure") ?? null;
  const labels = Object.fromEntries((summary?.methods ?? []).map((m) => [m.key, m.label]));
  const best = summary?.methods.find((m) => m.key === summary.best_method) ?? null;
  return (
    <section className="section dark-band" aria-labelledby="fail">
      <div className="wrap">
        <Heading id="fail" piece={5}>Where it fails</Heading>
        <p className="lead">
          This is the shortest game of the best agent among its test games. Watch how the stack grows and
          where the holes appear.
        </p>
        {item ? (
          <>
            <ReplayPlayer items={[item]} methodLabels={labels} showTabs={false} idPrefix="fail" />
            <div className="notes">
              <FailureNotes file={item.file} bestMean={best?.final_lines_mean ?? null} bestLabel={best?.label ?? null} />
              <h3 className="h3">Why this can happen</h3>
              <ul className="bullets">
                <li>The agent sees a few numbers (heights, holes, bumpiness, lines), not the full shape. Two different boards can look the same to it.</li>
                <li>It only judges the board after the current piece. It does not plan for the next pieces.</li>
                <li>A hole stays until every row above it is cleared, so one bad placement can cost a lot later.</li>
                <li>The random piece order can give a bad run, such as several S and Z pieces in a row.</li>
              </ul>
            </div>
          </>
        ) : <Missing what="The failure replay" />}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 9 Team */
export function Team() {
  return (
    <section className="section" aria-labelledby="team">
      <div className="wrap">
        <Heading id="team" piece={1}>Team and links</Heading>
        <div className="grid-2">
          <div>
            <h3 className="h3 sub">Team (group 3)</h3>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Team table">
              <table className="tbl">
                <thead><tr><th scope="col">Name</th><th scope="col">Student number</th><th scope="col">Contribution</th></tr></thead>
                <tbody>
                  {TEAM.map((t) => (
                    <tr key={t.no}><th scope="row">{t.name}</th><td>{t.no}</td><td>TBD by the team</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="h3 sub">Use of AI</h3>
            <p>
              We built this project with the help of Claude Code (Anthropic). We declare this use in the
              report. We checked the content ourselves and are responsible for it.
            </p>
          </div>
          <div>
            <h3 className="h3 sub">Links</h3>
            <ul className="links">
              <li><a href={REPORT}>Report (README on GitHub)</a></li>
              <li><a href={REPO}>Code repository</a></li>
              <li><a href={GYM}>Tetris Gymnasium (the environment)</a></li>
              <li><a href={UNI}>Bahçeşehir University</a></li>
            </ul>
            <p className="course-note">CMP4501 Introduction to AI and Expert Systems, Fall 2026.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
