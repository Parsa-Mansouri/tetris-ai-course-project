// Types for the JSON files in public/data (see docs/CONTRACTS.md section 6).

export type MethodRow = {
  key: string;
  label: string;
  kind: "method" | "baseline";
  final_lines_mean: number;
  final_lines_std: number;
  final_pieces_mean: number;
  final_pieces_std: number;
  episodes_to_threshold_mean: number | null;
  episodes_to_threshold_std: number | null;
  train_minutes_mean: number | null;
  episodes: number;
};

export type FinalRun = {
  key: string;
  label?: string;
  final_lines_mean: number;
  final_lines_std: number;
  n_seeds: number;
};

export type Summary = {
  generated_at: string;
  n_seeds: number;
  piece_cap: number;
  eval_episodes: number;
  ma_window: number;
  threshold_rule: string;
  methods: MethodRow[];
  experiments: Record<string, { runs: FinalRun[] }>;
  best_method: string;
  setup: {
    gamma: number;
    alpha_A: number;
    alpha_B: number;
    episodes_A: number;
    episodes_B: number;
    decay_d_A: number;
    c_holes: number;
    c_bump: number;
    n_actions: number;
    cpu: string;
  };
};

export type Series = {
  key: string;
  label: string;
  episodes: number[];
  mean: number[];
  std: number[];
};

export type Baseline = { key: string; label: string; mean: number; std: number };

export type Curves = { ma_window: number; series: Series[]; baselines: Baseline[] };

export type Experiment = {
  key: string;
  title: string;
  factor: string;
  finding: string | null;
  series: Series[];
  final: FinalRun[];
};

export type Experiments = { experiments: Experiment[] };

export type Epsilon = {
  series: { key: string; label: string; episodes: number[]; epsilon: number[] }[];
};

export type ExampleBoard = {
  board: number[][];
  heights: number[];
  holes: number | [number, number][];
  bumpiness: number;
  agg_height: number;
  max_height: number;
};

export type ReplayIndexItem = {
  label: string;
  title: string;
  method: string;
  file: string;
  // absent for the time-lapse (it holds several games, each with its own totals)
  lines?: number;
  pieces?: number;
};

export type Frame = { board: number[][]; lines: number; piece: number };

// One checkpoint of the time-lapse, as a slice [start, end] of the joined frames.
export type Stage = {
  pct: number;
  episode: number;
  lines: number;
  pieces: number;
  start: number;
  end: number;
};

export type Replay = {
  label: string;
  method: string;
  seed: number;
  episode_seed: number;
  total_lines: number;
  total_pieces: number;
  frames: Frame[];
  stages?: Stage[]; // time-lapse only
};

// Raw shape of replays/timelapse.json
export type RawTimelapse = {
  method: string;
  seed: number;
  episode_seed: number;
  stages: { pct: number; episode: number; total_lines: number; total_pieces: number; frames: Frame[] }[];
};

// long_game.json: the 1000-piece video game and the 10000-piece survival test of the final agent.
export type LongGame = {
  run: string;
  seed: number;
  video: { cap: number; game_seed: number; lines: number; pieces: number; max_lines: number };
  survival: { cap: number; max_lines: number; games: { game_seed: number; lines: number; pieces: number }[] };
};
