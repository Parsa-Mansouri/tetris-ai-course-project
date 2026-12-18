# Pilot, budget and chosen training length

This file records how we chose the training length and the step size α. Everything here comes from pilot runs. The pilot logs are in `results/tmp/`, which is not committed because they are diagnostics, not reported results.

**Machine:** AMD Ryzen 7 5800HS (8 cores, 16 threads), CPU only. Python 3.12, NumPy 2.5.

## 1. Speed of the environment
- One placement (one agent step) takes about **4.4 ms** with our exact fast drop (`tetris_rl/env.py`, `FastGroupedActions`). With the library's step-by-step drop it takes about 9.4 ms. `tests/test_env.py` checks that both give identical boards, masks and rewards.
- A random game lasts about 20 pieces. A good agent plays until the 500-piece cap, so one episode costs from about 0.1 s up to about 2 s.

## 2. Pilot 1: the brief's starting values do not learn
We used seed 1 for all pilots, single runs, and greedy evaluation on the 20 fixed evaluation seeds.

| pilot run | episodes | α | γ | shaped | eval lines (mean of 20 games) | eval pieces |
|---|---|---|---|---|---|---|
| A, α = 0.01 (brief start) | 200 | 0.01 | 0.95 | yes | 0.0 | 12.8 |
| A | 600 | 0.01 | 0.95 | yes | 6.35 | 49.35 |
| A | 600 | 0.01 | 0.95 | no | 7.5 | 52.05 |
| A | 600 | 0.001 | 0.95 | no | 0.0 | 8.35 |
| A | 600 | 0.001 | 0.95 | yes | 0.0 | 11.9 |
| A | 600 | 0.03 | 0.95 | no | 29.5 | 107.9 |
| A | 600 | 0.01 | 0.99 | no | 8.25 | 56.3 |
| B | 600 | 0.1 | 0.95 | yes | 0.0 | 29.5 |
| B | 600 | 0.1 | 0.95 | no | 0.0 | 30.4 |

**Why:** the features are scaled to about [0, 1], so each weight step α·difference·f_i is small. With α ≤ 0.01, 600 episodes are not enough.

## 3. Pilot 2: longer runs with larger α (stopped early, at about episode 850, once the answer was clear)
| pilot run | α | γ | shaped | eval at episode 750: lines | pieces |
|---|---|---|---|---|---|
| A | 0.03 | 0.95 | yes | 196.3 | 500.0 (every game reached the cap) |
| A | 0.1 | 0.95 | yes | 196.45 | 500.0 |
| A | 0.03 | 0.95 | no | 194.5 | 497.85 |
| A | 0.1 | 0.95 | no | 192.45 | 492.5 |
| A | 0.03 | 0.99 | yes | 186.05 | 479.25 |
| B | 0.1 | 0.95 | yes | 0.0 (episode 1500) | 30.9 |
| B | 0.3 | 0.95 | yes | 0.95 (episode 1500) | 26.95 |

- Method A's evaluation went 0 lines (episode 0) → 9.3 (episode 250) → 168.7 (episode 500) → 196.3 (episode 750), with α = 0.03.
- With the 500-piece cap, the most lines a game can have is 500·4/10 = 200. So Method A is close to the cap by episode 750.

## 4. Decision
- **Episodes: 1000 for every config.** Method A learns fully within this, and both methods get the same budget on the same x-axis.
- **Evaluation every 100 episodes** (plus episode 0 and the end), 20 greedy games on the fixed evaluation seeds.
- **Method A: α = 0.03**, chosen from pilot 1 because 0.01 learns too slowly. The formal sweep (seeds 101 and 102, never the test seeds) then checks α ∈ {0.01, 0.1} and γ ∈ {0.9, 0.99} around it.
- **Method B: α = 0.1** (brief default). The pilot showed no clear gain from 0.3.
- Checkpoints are saved every 10% of training, for the videos and the time-lapse.

**Honest note:** these pilots used seed 1, which is also one of the 5 reported seeds. The pilots only set α and the training length. All reported numbers come from the full runs in `scripts/run_all.py`, not from these pilots.

## 5. Budget estimate
- Method A run (1000 episodes, mostly long games, plus 11 evaluations of 20 games): about 20 min of CPU.
- Method B run: about 6 min (short games).
- Total: 3 A configs × 5 seeds + 4 sweep configs × 2 seeds = 23 A runs, 4 B configs × 5 seeds = 20 B runs, and 10 baseline evaluations. That is about 600 CPU-minutes, so about 1 hour of wall time on 12 parallel workers.
- The real wall time is written in each run's `timing.json`, and the README reports it.
