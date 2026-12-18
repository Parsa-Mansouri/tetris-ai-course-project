# Interface contracts (frozen; every module must follow these)

The goal: many people can write modules at the same time, and the modules still fit together. If you need to change a contract, say so in your report. Do not change one on your own.

## 1. Environment (`tetris_rl/env.py`, already written; do not change its API)
```python
from tetris_rl.env import make_env, FEATURE_NAMES, N_ACTIONS, board_features, random_legal_action
env = make_env(piece_cap=500)
obs, info = env.reset(seed=s)          # s >= 1 !
obs, r, terminated, truncated, info = env.step(a)
```
- `obs`: `np.ndarray (40, 6)` float64. These are the **raw** features of the board after each placement: `FEATURE_NAMES = ["agg_height", "max_height", "holes", "bumpiness", "lines", "topout"]`.
  - `agg_height` is the sum of the 10 column heights (0..200).
  - `max_height` is 0..20.
  - `holes` = empty cells with a block above them.
  - `bumpiness` = Σ|h_i − h_{i+1}|.
  - `lines` = lines this placement clears (0..4).
  - `topout` = 1 if this placement ends the game (the other features are 0 then).
- `info["action_mask"]`: `(40,)` bool. **Only pick actions where it is True.**
- `info["state_features"]`: `(4,)` = `[agg_height, max_height, holes, bumpiness]` of the current board (s). It is used for the shaping potential Φ(s).
- `info["board"]`: `(20, 10)` int, the current board without the falling piece. Values are 0 = empty, 2..8 = piece I, O, T, S, Z, J, L.
- `info["lines_cleared"]` (by the last step), `info["pieces"]` (placed so far), `info["piece_id"]` (2..8, the current piece).
- `r` is the **unmodified env reward** R: +1 per placement, +10·lines² for cleared lines, 0 on the game-over placement.
- `truncated=True` when `pieces >= piece_cap` (our own cap). Truncation is **not** terminal: the update still bootstraps from s'.

## 2. Features (`tetris_rl/features.py`, B1)
```python
NORM = {"agg_height": 200, "max_height": 20, "holes": 50, "bumpiness": 100, "lines": 4}
def normalize(obs: np.ndarray) -> np.ndarray      # (40,6) raw -> (40,7): 5 scaled features, topout, bias=1
def bin_key(row: np.ndarray, bins: dict) -> int   # one raw feature row (6,) -> table index φ(f(s,a))
def n_keys(bins: dict) -> int                     # size of the table
def potential(state_features: np.ndarray, c_holes: float, c_bump: float) -> float   # Φ(s) = −c_h·holes − c_b·bump
def shaping(phi_s: float, phi_s2: float, gamma: float, terminal: bool) -> float     # F = γΦ(s')−Φ(s); Φ(terminal)=0
```
- `bins` is a config dict of **np.digitize edges**: `{"holes": [1,2,3], "bumpiness": [3,6,10], "max_height": [5,10,15], "lines": [1,2,3,4]}`. Each feature's bin = `np.digitize(value, edges)`. The key is a mixed-radix combination of the bins. Every placement with `topout = 1` maps to **one extra reserved key** (the last index).

## 3. Agents (`tetris_rl/agents/`, B1)
All agents have the same interface:
```python
from tetris_rl.agents import make_agent
agent = make_agent(cfg: dict, seed: int)   # dispatch on cfg["method"] in {"approx_q","tabular_q","random","heuristic"}
a = agent.act(obs, mask, greedy: bool) -> int          # never returns an illegal action
agent.update(obs, action, reward, next_obs, next_mask, terminal: bool) -> float   # returns the TD difference (0 for baselines)
agent.end_episode() -> None        # ε_k = max(ε_min, ε_0·d^k) decay step
agent.epsilon -> float             # current ε (0 for baselines)
agent.save(path) / agent.load(path)   # JSON file (small, human-readable)
```
- Each agent owns `np.random.default_rng(seed)`. It never uses the global RNG.
- **Approx Q** (Lecture 09 s19–20):
  - `Q_w(s,a) = Σ_i w_i f_i(s,a)` with `f = normalize(obs)[a]` (7 features incl. bias). `w` starts at 0.
  - `difference = [r + γ·max_{a' legal} Q(s',a')] − Q(s,a)`. If `terminal`, the target is just `r`.
  - Then `w_i ← w_i + α·difference·f_i(s,a)`.
- **Tabular Q** (Lecture 08 s39):
  - The table is `Q[φ(f(s,a))]` over afterstate keys, plus a visit count `N[key]`.
  - `sample = r + γ·max_{a' legal} Q[φ(f(s',a'))]` (or `r` if terminal), then `Q ← (1−α)Q + α·sample`.
  - Option `cfg["exploration"] == "exploration_function"` (Lecture 09 s8): act greedily on `f(u,n) = u + k/(n+1)`, and use `max_{a'} f(Q(s',a'), N(s',a'))` in the target. In this mode ε = 0 is used.
- **Random**: uniform over legal actions.
- **Heuristic**: the legal placement with the fewest holes, with ties broken by the lowest aggregate height and then the lowest action id. A topout placement is picked only if every legal placement tops out.
- ε-greedy: with probability ε pick a uniform random legal action, else argmax Q over legal actions. Ties are broken at random with the agent's rng.
- `d = (ε_min/ε_0) ** (1 / (reach_frac · episodes))`, so ε reaches ε_min after `reach_frac` of training.

## 4. Config (`configs/<name>.yaml`, B2)
```yaml
name: A_main
method: approx_q          # approx_q | tabular_q | random | heuristic
episodes: 300             # set by the pilot (results/budget.md)
piece_cap: 500
gamma: 0.95
alpha: 0.01
epsilon: {start: 1.0, min: 0.01, reach_frac: 0.65}
exploration: epsilon_greedy   # or exploration_function (tabular only)
explore_k: 1.0
reward: {shaped: true, c_holes: 0.1, c_bump: 0.02}
bins: {holes: [1,2,3], bumpiness: [3,6,10], max_height: [5,10,15], lines: [1,2,3,4]}
eval: {every: 30, episodes: 20, seed_base: 10000000}   # eval episode i uses seed seed_base+i+1
checkpoints: [0.0, 0.1, 0.5, 1.0]
```
- Training episode k of run seed s uses env seed `s * 100000 + k + 1`. Main seeds are 1..5. Hyper-parameter sweep seeds are 101, 102, so the sweep never touches the test seeds.

## 5. Results layout (B2 writes, B4 and B3 read)
```
results/<run_name>/seed<s>/
  config.yaml        resolved config (incl. computed decay d)
  train.csv          episode,return_shaped,return_env,lines,pieces,epsilon,seconds
  eval.csv           episode,eval_lines_mean,eval_lines_std,eval_pieces_mean   (episode = training episodes done; row at 0 and every eval.every, and at the end)
  final_eval.csv     eval_seed,lines,pieces          (20 greedy games of the final agent)
  ckpt_000.json ckpt_010.json ckpt_050.json ckpt_100.json   (percent of training)
  timing.json        {"train_seconds":..., "cpu": "..."}
```
- Baselines (`random`, `heuristic`) have only `config.yaml`, `final_eval.csv` and `timing.json`.
- The run manifest is `configs/runs.yaml`: a list of `{name, config, seeds}`.

## 6. Report data (B4 writes from results/ only; B5 reads)
`results/summary.json` (also copied to `website/public/data/summary.json`):
```json
{
  "generated_at": "ISO time", "n_seeds": 5, "piece_cap": 500, "eval_episodes": 20, "ma_window": 20,
  "threshold_rule": "first evaluation whose mean lines >= 50% of that seed's final mean lines",
  "methods": [
    {"key": "A_main", "label": "Approximate Q-learning (linear)", "kind": "method",
     "final_lines_mean": 0, "final_lines_std": 0, "final_pieces_mean": 0, "final_pieces_std": 0,
     "episodes_to_threshold_mean": 0, "episodes_to_threshold_std": 0, "train_minutes_mean": 0, "episodes": 0}
  ],
  "experiments": { "<exp_key>": {"runs": [{"key": "...", "final_lines_mean": 0, "final_lines_std": 0, "n_seeds": 5}]} },
  "best_method": "A_main",
  "setup": {"gamma": 0, "alpha_A": 0, "alpha_B": 0, "episodes_A": 0, "episodes_B": 0, "decay_d_A": 0, "c_holes": 0, "c_bump": 0, "n_actions": 40, "cpu": "..."}
}
```
`kind` is `"method"` or `"baseline"`. Std is **over seeds** (the std of the per-seed means).

`website/public/data/curves.json`:
`{"ma_window": 20, "series": [{"key","label","episodes":[...],"mean":[...],"std":[...]}], "baselines": [{"key","label","mean","std"}]}`. Downsample to ≤ 300 points per series.

`website/public/data/experiments.json`:
`{"experiments": [{"key","title","factor","finding","series":[same as curves],"final":[{"key","label","final_lines_mean","final_lines_std","n_seeds"}]}]}`. The `finding` sentence comes from `docs/findings.yaml` (human-written text with `{run.metric}` placeholders that B4 formats from the data). If a finding is missing, it is `null`.

`website/public/data/epsilon.json`: `{"series": [{"key","label","episodes":[...],"epsilon":[...]}]}`

`website/public/data/replays/index.json`: `[{"label":"early","title":"Early (10% of training)","method":"A_main","file":"early.json","lines":n,"pieces":n}]`
`website/public/data/replays/<label>.json`: `{"label","method","seed","episode_seed","total_lines","total_pieces","frames":[{"board":[[20 rows of 10 ints]],"lines":cumulative_lines,"piece":pieces_so_far}]}`. There is one frame per placement plus the start frame. Cell values are **0 = empty, 1..7 = I, O, T, S, Z, J, L** (library id − 1).

`website/public/data/replays/timelapse.json` (best method, its median seed, one greedy game per available `ckpt_XXX.json` on the same game seed): `{"method","seed","episode_seed","stages":[{"pct":30,"episode":450,"total_lines":n,"total_pieces":k,"frames":[{"board","lines","piece"}]}]}`, at most 40 frames per stage (first and last kept), episode = round(pct/100 * episodes). It has an extra `replays/index.json` entry `{"label":"timelapse","title":"Time-lapse of learning (0% to 100%)","method":"A_main","file":"timelapse.json"}` (no `lines`/`pieces` keys; skipped if fewer than 3 checkpoints exist).

Replay labels: `early` (ckpt_010 of the best method), `middle` (ckpt_050), `final` (ckpt_100), `other_final` (ckpt_100 of the other method), `failure` (the final best agent's shortest game among its eval seeds).

## 7. Media
- Videos: `media/clip_{early,middle,final,other_final,failure}.mp4`, 10–20 s and < 10 MB each.
- `media/clip_timelapse.mp4`: 15-20 s, < 10 MB. One title card ("Training 30% / episode 450", 0.5 s) plus a ~1.1 s game per checkpoint (0%, 10%, ... 100%), same game seed, header shows lines/pieces and a progress strip of ticks. Made by `python -m tetris_rl.record`.
- Plots (PNG + SVG): `media/curves_main.*`, `media/exp_<key>.*`, `media/epsilon.*`, `media/board_example.png`.
- Piece palette (video, plots and website): 1 I `#3FC1D9`, 2 O `#F2C94C`, 3 T `#A66CFF`, 4 S `#4CC38A`, 5 Z `#F2555A`, 6 J `#4C7BF2`, 7 L `#F2994A`. Empty is the background.

## 8. Experiments (one factor at a time; the base run is the `_main` config)
| key | runs | factor |
|---|---|---|
| main | A_main, B_main, random, heuristic | method |
| reward_shaping | A_main vs A_default_reward | `reward.shaped` |
| eps_decay | A_main vs A_fast_decay | `epsilon.reach_frac` (0.65 vs 0.2) |
| bins | B_main vs B_coarse_bins vs B_fine_bins | `bins.max_height` edges |
| explore_fn | B_main vs B_explore_fn | ε-greedy vs f(u,n)=u+k/n |
| sweep_A | A_sweep_* (seeds 101, 102) | α and γ, used only to choose the hyper-parameters |

## 9. Rules for everyone
- **Never invent a result number.** Use `TBD (filled by scripts/make_report_assets.py)` until data exists. Fake data for testing lives only in a temp folder or `website/fixtures/`, and never in `results/`, `media/` or `website/public/data/`.
- Write simple Python: NumPy only for the agents, type hints, and comments that explain the RL idea. Short, simple English (the team are non-native speakers).
- The Python interpreter is `.venv/Scripts/python` (Windows). Run commands from the repo root.
