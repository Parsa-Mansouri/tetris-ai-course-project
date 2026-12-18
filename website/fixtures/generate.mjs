// FAKE data generator. For development only. Not real results.
// Writes JSON files in the same shape as docs/CONTRACTS.md section 6.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 10, H = 20;

// small seeded random generator (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- tiny Tetris simulator (fake replays) ----------
const SHAPES = [
  [[1, 1, 1, 1]], // I = 1
  [[1, 1], [1, 1]], // O = 2
  [[0, 1, 0], [1, 1, 1]], // T = 3
  [[0, 1, 1], [1, 1, 0]], // S = 4
  [[1, 1, 0], [0, 1, 1]], // Z = 5
  [[1, 0, 0], [1, 1, 1]], // J = 6
  [[0, 0, 1], [1, 1, 1]], // L = 7
];
const rotate = (m) => m[0].map((_, c) => m.map((_, r) => m[m.length - 1 - r][c]));
const rotations = (m) => {
  const seen = new Set(), out = [];
  let cur = m;
  for (let i = 0; i < 4; i++) {
    const k = JSON.stringify(cur);
    if (!seen.has(k)) { seen.add(k); out.push(cur); }
    cur = rotate(cur);
  }
  return out;
};
const ROTS = SHAPES.map(rotations);

const collides = (b, m, x, y) =>
  m.some((row, r) => row.some((v, c) => v && (y + r >= H || b[y + r][x + c])));

function features(b) {
  const heights = [];
  for (let c = 0; c < W; c++) {
    let h = 0;
    for (let r = 0; r < H; r++) if (b[r][c]) { h = H - r; break; }
    heights.push(h);
  }
  let holes = 0;
  for (let c = 0; c < W; c++) {
    let seen = false;
    for (let r = 0; r < H; r++) { if (b[r][c]) seen = true; else if (seen) holes++; }
  }
  let bump = 0;
  for (let c = 0; c < W - 1; c++) bump += Math.abs(heights[c] - heights[c + 1]);
  const agg = heights.reduce((a, b2) => a + b2, 0);
  return { heights, holes, bumpiness: bump, agg_height: agg, max_height: Math.max(...heights) };
}

function place(board, m, x, id) {
  let y = 0;
  while (!collides(board, m, x, y + 1)) y++;
  const b = board.map((r) => r.slice());
  m.forEach((row, r) => row.forEach((v, c) => { if (v) b[y + r][x + c] = id; }));
  const kept = b.filter((r) => r.some((v) => v === 0));
  const cleared = H - kept.length;
  while (kept.length < H) kept.unshift(new Array(W).fill(0));
  return { board: kept, cleared };
}

function playGame(seed, skill, cap) {
  const rand = rng(seed);
  let bag = [];
  const next = () => {
    if (!bag.length) { bag = [1, 2, 3, 4, 5, 6, 7]; for (let i = 6; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    return bag.pop();
  };
  let board = Array.from({ length: H }, () => new Array(W).fill(0));
  let lines = 0;
  const frames = [{ board, lines: 0, piece: 0 }];
  for (let p = 1; p <= cap; p++) {
    const id = next();
    const options = [];
    for (const m of ROTS[id - 1]) {
      for (let x = 0; x + m[0].length <= W; x++) {
        if (collides(board, m, x, 0)) continue;
        const res = place(board, m, x, id);
        const f = features(res.board);
        const score = res.cleared * 6 - f.holes * 4 - f.agg_height * 0.35 - f.bumpiness * 0.25 - f.max_height * 0.2 + rand() * 0.5;
        options.push({ res, score });
      }
    }
    if (!options.length) break; // game over
    let pick;
    if (rand() < skill) pick = options.reduce((a, b) => (b.score > a.score ? b : a));
    else pick = options[Math.floor(rand() * options.length)];
    board = pick.res.board;
    lines += pick.res.cleared;
    frames.push({ board, lines, piece: p });
  }
  return { frames, lines, pieces: frames.length - 1 };
}

// ---------- replays ----------
const replaySpecs = [
  { label: "early", title: "Early (10% of training)", method: "A_main", skill: 0.2, seed: 11 },
  { label: "middle", title: "Middle (50% of training)", method: "A_main", skill: 0.8, seed: 12 },
  { label: "final", title: "Final (100% of training)", method: "A_main", skill: 0.985, seed: 13 },
  { label: "other_final", title: "Method B, final", method: "B_main", skill: 0.9, seed: 14 },
];
const index = [];
let midBoard = null;
for (const s of replaySpecs) {
  const g = playGame(s.seed, s.skill, 500);
  if (s.label === "middle") midBoard = g.frames[Math.min(30, g.frames.length - 1)].board;
  const file = `${s.label}.json`;
  mkdirSync(join(OUT, "data/replays"), { recursive: true });
  writeFileSync(join(OUT, "data/replays", file), JSON.stringify({ label: s.label, method: s.method, seed: 1, episode_seed: s.seed, total_lines: g.lines, total_pieces: g.pieces, frames: g.frames }));
  index.push({ label: s.label, title: s.title, method: s.method, file, lines: g.lines, pieces: g.pieces });
}
// failure: shortest of several games by the final-like agent
let worst = null;
for (let sd = 100; sd < 112; sd++) {
  const g = playGame(sd, 0.9, 500);
  if (!worst || g.pieces < worst.g.pieces) worst = { g, sd };
}
writeFileSync(join(OUT, "data/replays/failure.json"), JSON.stringify({ label: "failure", method: "A_main", seed: 1, episode_seed: worst.sd, total_lines: worst.g.lines, total_pieces: worst.g.pieces, frames: worst.g.frames }));
index.push({ label: "failure", title: "Failure case (shortest game)", method: "A_main", file: "failure.json", lines: worst.g.lines, pieces: worst.g.pieces });
writeFileSync(join(OUT, "data/replays/index.json"), JSON.stringify(index));

// example board with a few holes (hand-edited copy of a middle-game board)
const eb = midBoard.map((r) => r.slice());
writeFileSync(join(OUT, "data/example_board.json"), JSON.stringify({ board: eb, ...(({ heights, holes, bumpiness, agg_height, max_height }) => ({ heights, holes, bumpiness, agg_height, max_height }))(features(eb)) }));

// ---------- curves ----------
const rand = rng(7);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand());
function curve(episodes, final, speed, noise) {
  const xs = [], mean = [], std = [];
  for (let k = 0; k <= episodes; k += Math.max(1, Math.round(episodes / 60))) {
    const t = k / episodes;
    xs.push(k);
    mean.push(Math.max(0, final * (1 - Math.exp(-speed * t)) + gauss() * noise * final));
    std.push(final * (0.05 + 0.25 * (1 - Math.exp(-speed * t))) * (0.7 + rand() * 0.6));
  }
  return { episodes: xs, mean, std };
}
const EP = 300;
const mk = (key, label, final, speed, noise = 0.015) => ({ key, label, ...curve(EP, final, speed, noise) });
const base = [
  { key: "random", label: "Random agent", mean: 2.1, std: 0.3 },
  { key: "heuristic", label: "Hand rule (fewest holes)", mean: 88, std: 4 },
];
const curves = { ma_window: 20, series: [mk("A_main", "Approximate Q-learning (linear)", 140, 4), mk("B_main", "Tabular Q-learning (binned)", 60, 3)], baselines: base };
writeFileSync(join(OUT, "data/curves.json"), JSON.stringify(curves));

const finals = (series, n = 5) => series.map((s) => ({ key: s.key, label: s.label, final_lines_mean: s.mean[s.mean.length - 1], final_lines_std: s.std[s.std.length - 1], n_seeds: n }));
const exp = (key, title, factor, finding, specs) => {
  const series = specs.map(([k, l, f, sp]) => mk(k, l, f, sp));
  return { key, title, factor, finding, series, final: finals(series) };
};
const experiments = {
  experiments: [
    exp("reward_shaping", "Reward shaping", "reward.shaped", "FAKE finding: shaped reward reaches a higher score than the default reward.", [["A_main", "Shaped reward", 140, 4], ["A_default_reward", "Default reward", 90, 3]]),
    exp("eps_decay", "Exploration decay", "epsilon.reach_frac (0.65 vs 0.2)", "FAKE finding: slow decay is a bit better.", [["A_main", "Slow decay (0.65)", 140, 4], ["A_fast_decay", "Fast decay (0.2)", 115, 5]]),
    exp("bins", "Number of bins", "bins.max_height edges", "FAKE finding: finer bins learn slower.", [["B_coarse_bins", "Coarse bins", 45, 4], ["B_main", "Main bins", 60, 3], ["B_fine_bins", "Fine bins", 52, 2]]),
    exp("explore_fn", "Exploration function", "epsilon-greedy vs f(u,n)=u+k/n", null, [["B_main", "Epsilon-greedy", 60, 3], ["B_explore_fn", "Exploration function", 66, 3.5]]),
  ],
};
writeFileSync(join(OUT, "data/experiments.json"), JSON.stringify(experiments));

// ---------- epsilon ----------
const dA = Math.pow(0.01, 1 / (0.65 * EP));
const dFast = Math.pow(0.01, 1 / (0.2 * EP));
const eps = (d) => { const xs = [], ys = []; for (let k = 0; k <= EP; k += 5) { xs.push(k); ys.push(Math.max(0.01, Math.pow(d, k))); } return { episodes: xs, epsilon: ys }; };
writeFileSync(join(OUT, "data/epsilon.json"), JSON.stringify({ series: [{ key: "A_main", label: "Slow decay (reach 65%)", ...eps(dA) }, { key: "A_fast_decay", label: "Fast decay (reach 20%)", ...eps(dFast) }] }));

// ---------- summary ----------
const last = (a) => a[a.length - 1];
const methods = [
  { key: "A_main", label: "Approximate Q-learning (linear)", kind: "method", final_lines_mean: last(curves.series[0].mean), final_lines_std: last(curves.series[0].std), final_pieces_mean: 360, final_pieces_std: 40, episodes_to_threshold_mean: 60, episodes_to_threshold_std: 12, train_minutes_mean: 41, episodes: EP },
  { key: "B_main", label: "Tabular Q-learning (binned)", kind: "method", final_lines_mean: last(curves.series[1].mean), final_lines_std: last(curves.series[1].std), final_pieces_mean: 190, final_pieces_std: 35, episodes_to_threshold_mean: 90, episodes_to_threshold_std: 20, train_minutes_mean: 38, episodes: EP },
  { key: "random", label: "Random agent", kind: "baseline", final_lines_mean: 2.1, final_lines_std: 0.3, final_pieces_mean: 24, final_pieces_std: 2, episodes_to_threshold_mean: null, episodes_to_threshold_std: null, train_minutes_mean: null, episodes: 0 },
  { key: "heuristic", label: "Hand rule (fewest holes)", kind: "baseline", final_lines_mean: 88, final_lines_std: 4, final_pieces_mean: 250, final_pieces_std: 10, episodes_to_threshold_mean: null, episodes_to_threshold_std: null, train_minutes_mean: null, episodes: 0 },
];
const expSummary = {};
for (const e of experiments.experiments) expSummary[e.key] = { runs: e.final };
writeFileSync(join(OUT, "data/summary.json"), JSON.stringify({
  generated_at: "FAKE FIXTURE (not real results)", n_seeds: 5, piece_cap: 500, eval_episodes: 20, ma_window: 20,
  threshold_rule: "first evaluation whose mean lines >= 50% of that seed's final mean lines",
  methods, experiments: expSummary, best_method: "A_main",
  setup: { gamma: 0.95, alpha_A: 0.01, alpha_B: 0.1, episodes_A: EP, episodes_B: EP, decay_d_A: dA, c_holes: 0.1, c_bump: 0.02, n_actions: 40, cpu: "FAKE CPU" },
}));
console.log("FAKE fixtures written to", join(OUT, "data"));
