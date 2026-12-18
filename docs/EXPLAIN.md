# EXPLAIN: the project in plain English

For the three team members. Read this before the exam and before you explain the project. Short sentences on purpose. The full report is `README.md`.

**The idea in 5 lines.**
1. The agent plays Tetris. It picks where to put each piece.
2. It scores each possible placement with a number (the Q value).
3. It plays many games. After each move it fixes its numbers a little (Q-learning).
4. Method A keeps the numbers in a small formula (7 weights). Method B keeps them in a table.
5. We compare both against a random player, with 5 seeds, and we plot learning curves.

---

## 1. Walkthrough, file by file

### `tetris_rl/env.py` (the environment)
- Wraps the library `tetris-gymnasium`. One action = "put this piece in column x with rotation rot". That gives 40 actions (`a = 4x + rot`).
- For each of the 40 actions it gives 6 raw numbers about the board after the placement: `agg_height`, `max_height`, `holes`, `bumpiness`, `lines`, `topout`.
- It gives an action mask. Illegal placements are False. The agent must only pick True ones.
- Reward: +1 per piece, +10 x lines^2, 0 when the game ends.
- Our own cap: the episode is truncated after 500 pieces.
- Why our own features: the library gives an all-zero board when the game ends. That looks like a perfect board. The `topout` flag fixes this.

### `tetris_rl/features.py` (features, bins, shaping, epsilon)
- `normalize`: divides the raw numbers by constants (200, 20, 50, 100, 4), keeps `topout`, adds a bias of 1. Result: 7 numbers near [0,1].
- `bin_key` and `n_keys`: cut the numbers into bins (`np.digitize`) and make one table index. Topout gets its own last key.
- `potential` and `shaping`: Phi(s) = -0.1 x holes - 0.02 x bumpiness, and F = gamma x Phi(s') - Phi(s).
- Also the epsilon schedule and the decay rate d.

### `tetris_rl/agents/approx_q.py` (Method A)
- Keeps 7 weights `w`, all 0 at the start.
- `Q(s,a) = w . f(s,a)`.
- Update: `difference = (r + gamma x max over legal a' of Q(s',a')) - Q(s,a)`, then `w_i += alpha x difference x f_i`.
- If the game is over, the target is only `r`.

### `tetris_rl/agents/tabular_q.py` (Method B)
- Keeps a table `Q[key]` and a visit count `N[key]`.
- Update: `sample = r + gamma x max Q[key of next legal actions]`, then `Q[key] = (1-alpha) Q[key] + alpha x sample`.
- Optional exploration function: act on `Q + k/(N+1)`. Then epsilon is 0.

### `tetris_rl/agents/random_agent.py` and `heuristic_agent.py` (baselines)
- Random: any legal action.
- Heuristic: fewest holes, then lowest total height, then lowest action id. It does not learn.

### `tetris_rl/agents/__init__.py`
- `make_agent(cfg, seed)` builds the right agent from `cfg["method"]`.

### `tetris_rl/train.py`
- Plays the training episodes. For each step: act (epsilon-greedy), step the env, compute shaped reward `R + F`, call `agent.update`.
- At the end of each episode: decay epsilon.
- Every 100 episodes (also at episode 0 and at the end): a greedy evaluation on 20 fixed seeds. The training reward is the shaped reward R + F (only when reward.shaped is true). It also saves a checkpoint every 10% of training (0%, 10%, ..., 100%). Early = 10%, middle = 50%, final = 100%; all 11 are used for the time-lapse video.
- Writes `results/<name>/seed<s>/` with `train.csv`, `eval.csv`, `final_eval.csv`, checkpoints, `config.yaml`, `timing.json`.

### `tetris_rl/evaluate.py`
- Runs greedy games (no exploration, no learning). Used for baselines (writes `final_eval.csv`) and for checking a checkpoint (prints mean and std).

### `tetris_rl/record.py`
- Replays saved agents, draws frames with Pillow, writes the videos in `media/` and the replay JSON files for the website.

### `configs/*.yaml` and `configs/runs.yaml`
- One file per run: method, episodes, gamma, alpha, epsilon, reward options, bins.
- Each experiment differs from `A_main` or `B_main` in ONE thing. `runs.yaml` lists all runs and their seeds.

### `scripts/run_all.py` and `run_all.sh`
- `run_all.py` runs every run in parallel and skips finished ones. `run_all.sh` does: run all, then make the report assets, then record videos.

### `scripts/make_report_assets.py`
- Reads only `results/`. Makes `summary.json`, the curve and experiment JSON files, the plots in `media/`, and fills the result table in `README.md` between the two marker comments.

### `website/`
- A Next.js project page. It reads the JSON files from `website/public/data/` and plays the replays.

### `tests/test_updates.py`
- Checks the hand-worked example below with code.

---

## 2. The hand-worked example (exam practice)

### 2.1 Approximate Q-learning, step by step

Seven features: agg_height, max_height, holes, bumpiness, lines, topout, bias. Already normalised.

```
w        = [-0.5, -1.0, -2.0, -0.5, 2.0, -3.0, 1.0]
f(s,a)   = [ 0.30, 0.25, 0.04, 0.10, 0.25, 0, 1 ]
```

**Step 1. Current value.** Q(s,a) = w . f
= (-0.5)(0.30) + (-1.0)(0.25) + (-2.0)(0.04) + (-0.5)(0.10) + (2.0)(0.25) + (-3.0)(0) + (1.0)(1)
= -0.15 - 0.25 - 0.08 - 0.05 + 0.50 + 0 + 1 = **0.97**

**Step 2. Values in the next state s'.** Two legal actions:
- f(s',a1) = [0.32, 0.25, 0.04, 0.12, 0, 0, 1] gives Q = **0.45**
- f(s',a2) = [0.28, 0.20, 0.06, 0.08, 0, 0, 1] gives Q = **0.50**
- A third action is **illegal**, with f = [0,0,0,0,1,0,1] and Q = 3.0. We **ignore** it. It is not in the max.

So max over legal a' = **0.50**.

**Step 3. Target.** R = 1, gamma = 0.95.
target = 1 + 0.95 x 0.50 = **1.475**

**Step 4. Difference.** difference = target - Q(s,a) = 1.475 - 0.97 = **0.505**

**Step 5. Update.** alpha = 0.01. Each weight: w_i <- w_i + 0.01 x 0.505 x f_i = w_i + 0.00505 x f_i.
- w_bias: 1.0 + 0.00505 x 1 = **1.00505**
- w_lines: 2.0 + 0.00505 x 0.25 = **2.0012625**
- w_agg_height: -0.5 + 0.00505 x 0.30 = -0.498485
- w_max_height: -1.0 + 0.00505 x 0.25 = -0.9987375
- w_holes: -2.0 + 0.00505 x 0.04 = -1.999798
- w_bumpiness: -0.5 + 0.00505 x 0.10 = -0.499495
- w_topout: unchanged (f = 0)

The difference is positive, so the value of this placement goes up.

**Terminal case.** If s' is game over, there is no next value. target = R only. (Here: target = 1, difference = 0.03.)

### 2.2 Tabular Q-learning

A key has Q[key] = 2.0. One line was cleared, so R = 1 + 10 = 11. The next legal keys have Q = 3.0 and 5.0. gamma = 0.95, alpha = 0.1.
- sample = 11 + 0.95 x 5 = **15.75**
- Q[key] <- (1 - 0.1) x 2.0 + 0.1 x 15.75 = 1.8 + 1.575 = **3.375**

Terminal with R = 0: Q[key] <- 0.9 x 2.0 + 0.1 x 0 = **1.8**.

### 2.3 Reward shaping

c_h = 0.1, c_b = 0.02.
- s has 4 holes and bumpiness 10: Phi(s) = -0.4 - 0.2 = **-0.6**
- s' has 5 holes and bumpiness 8: Phi(s') = -0.5 - 0.16 = **-0.66**
- F = 0.95 x (-0.66) - (-0.6) = -0.627 + 0.6 = **-0.027** (a small penalty: one more hole)
- If s' is terminal, Phi(s') = 0, so F = 0 + 0.6 = **+0.6**. The +0.6 just gives back the -Phi(s) charged earlier. Over a whole game the shaping adds up to -Phi(s_0), the same for every policy.

### 2.4 Epsilon schedule

eps_0 = 1.0, eps_min = 0.01, reach_frac = 0.65, 300 episodes.
- 0.65 x 300 = 195 episodes.
- d = (0.01 / 1.0)^(1/195) = 0.01^(1/195) = **0.97666** (checked with Python: 0.9766604...).
- eps_k = max(0.01, 1.0 x d^k). After 195 episodes, d^195 = 0.01, so eps reaches 0.01.

---

## 3. Glossary

- **Agent:** the learner (our program).
- **Environment:** the game (Tetris).
- **State s:** the situation: board, current piece, queue (and the hidden 7-bag state). The observation shows all that matters for the current placement; only the remaining bag contents are hidden.
- **Action a:** a placement (column + rotation). 40 in total, some illegal.
- **Afterstate:** the board right after our placement, before the next random piece. We score this.
- **Reward R:** the number the env gives after a step.
- **Return G_t:** the discounted sum of rewards from step t on: r_{t+1} + gamma r_{t+2} + gamma^2 r_{t+3} + ...
- **Policy:** the rule that picks an action in a state.
- **Q(s,a):** how good it is to take a in s (expected future reward).
- **Discount gamma:** how much we care about the future (0.95).
- **Learning rate alpha:** how big each update step is.
- **TD (temporal difference):** learning from one step: new target minus old estimate.
- **Epsilon-greedy:** with probability epsilon act randomly, else take the best action.
- **Exploration function:** f(u,n) = u + k/(n+1). Rarely tried options get a bonus. The lecture writes k/n; we add 1 so n = 0 does not divide by zero.
- **Feature:** a number that describes the board (holes, height, ...).
- **Linear approximation:** Q is a weighted sum of features.
- **Generalisation:** learning about one board helps on other boards.
- **Bin:** a range of values treated as one (for example holes 3+).
- **Shaping:** adding an extra reward to guide learning.
- **Potential-based shaping:** the extra reward is gamma x Phi(s') - Phi(s). It keeps the optimal policy.
- **Terminated:** the game ended (topout).
- **Truncated:** we stopped it (500 pieces cap).
- **Seed:** a number that fixes the random generator, so a run can be repeated.
- **Greedy evaluation:** play with epsilon = 0 and no learning.
- **MDP:** states, actions, transitions, rewards, discount.

---

## 4. Likely questions

**1. What is your MDP?**
States: board + current piece + queue (and the hidden 7-bag state). Actions: 40 placements (only legal ones). Transitions: the board change is fixed, the next piece is random (7-bag), so P is stochastic. Reward: +1 per piece, +10 x lines^2, 0 at game over. Gamma = 0.95. The game ends at topout. We truncate at 500 pieces. The observation (board, current piece, queue) shows everything that matters for the current placement. Only the remaining 7-bag contents, which decide later pieces, are hidden. So the env is almost fully observable. Our agent sees far less: only afterstate features -> partially observed state representation.

**2. Why afterstates?**
After we choose a placement, the board is known. Only the next piece is random. So we can score the resulting board directly. This is simpler than guessing what a rotate or move would do, and it makes each of the 40 actions have its own feature vector.

**3. Why does the linear method generalise?**
Its 7 weights are shared by all boards. If it learns that holes are bad on one board, it knows it on every board (Lecture 09, slide 13). A table only knows keys it has visited.

**4. Why does potential-based shaping keep the optimal policy?**
F = gamma x Phi(s') - Phi(s) telescopes over an episode. The discounted sum is: sum of gamma^t F_t = gamma^T Phi(s_T) - Phi(s_0). We set Phi(terminal) = 0, so this equals -Phi(s_0), which is the same for every policy (the start state does not depend on the policy). At the 500-piece cap, gamma^500 is about 7e-12, so the end term is negligible. Also, Phi(s) is the same for all actions compared in one state s, so the argmax does not change (Ng, Harada and Russell, 1999). The best policy is the same.

**5. How does your epsilon schedule work?**
eps_k = max(eps_min, eps_0 x d^k), with eps_0 = 1, eps_min = 0.01. We choose d so that epsilon reaches eps_min after 65% of training (d = 0.01^(1/(0.65 x episodes)), for our 1000 episodes d = 0.99294). Early: explore a lot. Late: mostly use what was learned. We also test a fast decay (20%).

**6. Why 5 seeds?**
One run can be lucky or unlucky because of random pieces and random exploration. With 5 seeds we can show a mean and a standard deviation. It is still a small number, so we say the spread is only a rough estimate.

**7. Why a piece cap of 500?**
The library never stops a game. A good agent could play forever and one run would take too long. The cap keeps the compute small. It is truncation, not game over: we still bootstrap from the next state. The drawback: we measure play only up to 500 pieces.

**8. Where does the agent fail?**
In general: it creates holes that are hard to remove, it can build a tall stack when the pieces are unlucky, and it cannot see the next piece. Our features do not show the exact board shape. In our runs: the failure clip is A_main seed 5 on eval game seed 10000003. It stops after 39 lines and 123 pieces. But this is not a piece order that the agent cannot handle. In `results/A_main/seed5/final_eval.csv`, the same agent on the same game seed 10000003 got 198 lines and 500 pieces, and all 20 final eval games of seed 5 reached the cap. The clip is the shortest of 20 fresh replays (made by `record.py`). It differs from `final_eval.csv` because ties between equal actions are broken at random, and the random state is different in the replay. So one unlucky tie-break chain can end a game early, even for a good agent. The weakest seed is A_main seed 2 (54.5 lines on average). Method B fails much earlier: it dies after about 32 pieces and clears almost no lines (see section 5).

**9. What does the topout flag fix?**
For a game-over placement the library returns an all-zero board. Features computed from it would look like a perfect empty board, so the agent would think dying is great. We compute our own features and set topout = 1 (the other features are 0). The table also has one extra key for topout. The agent can then learn that topout is very bad.

**10. How did you choose the hyperparameters?**
First we did short pilot runs on seed 1 (see results/budget.md). With alpha = 0.01 the linear agent learned almost nothing in 600 episodes, because our features are small numbers (0 to 1), so each step is small. With alpha = 0.03 it learned well. So we use alpha = 0.03 and 1000 episodes. Then a small sweep checked alpha (0.01, 0.1) and gamma (0.9, 0.99), one factor at a time, on sweep seeds 101 and 102 only. Honest note: the pilot used seed 1, but it only chose alpha and the number of episodes. The shaping constants (0.1, 0.02) and the bin edges were set by hand. Sweep result (2 seeds, final lines): alpha = 0.01 gave 7.8, alpha = 0.1 gave 196.2, gamma = 0.9 gave 192.8, gamma = 0.99 gave 193.6. So alpha = 0.01 is too small (as in the pilot). Alpha = 0.1 and both gamma values work as well as or better than our main setting. We kept alpha = 0.03 and gamma = 0.95 because we chose them before the sweep. We did not tune on the final result.

**11. Which method won, and why?**
Method A (linear approximation) won clearly. A_main: 166.0 +- 55.9 lines and 430.2 +- 130.4 pieces. B_main: 0.1 +- 0.1 lines and 31.6 +- 0.6 pieces. Random: 0.0 lines, 19.3 pieces. Heuristic (fewest holes): 12.1 lines, 58.2 pieces. The maximum is 200 lines (500 pieces). Why: A has only 7 weights, and they are shared by all boards, so it should generalise (Lecture 09; this is our hypothesis, we did not test it). B has a table, and 1000 episodes are far too few to fill it, so most keys are never seen (only 36 to 38 of 321 keys were visited in a B_main checkpoint). B is only a little better than random in survival (31.6 vs 19.3 pieces) and does not clear lines. A also beats the heuristic by a wide margin. A takes more time: 26.2 min per run against 6.2 min for B.

**12. Did reward shaping help?**
No. In our runs it did not help. A_main (with shaping): 166.0 +- 55.9 lines. A_default_reward (no shaping): 194.2 +- 3.9 lines. Per seed, A_main: 196.8, 54.5, 185.9, 196.6, 196.1. Per seed, no shaping: 196.1, 196.9, 196.0, 195.7, 186.5. Four of five A_main seeds are as good as the default. Seed 2 is the problem and makes the std big. We report this as it is. Theory says potential-based shaping keeps the best policy, so this is not a contradiction. Theory is about the best policy, not about how fast or how stably a linear learner finds it. Our explanation is a HYPOTHESIS, we did not test it: (a) the env already gives +1 per piece, which is a strong survival signal, so the shaping adds little; (b) shaping adds noise to the targets, and with alpha = 0.03 this may make the weights unstable in one seed; (c) at the last step Phi(terminal) = 0, so the agent gets F = -Phi(s) at topout (a bonus when the board is bad, see 2.3), which adds a small pull in a wrong direction near the end. We have only 5 seeds, so one bad seed counts a lot.

**13. Did the epsilon decay matter?**
Yes. A_fast_decay (epsilon reaches the minimum after 20% of training) gave 53.3 +- 28.6 lines. The slow decay (65%) gave 166.0 +- 55.9. So slow decay is better in our setup: a possible reason (hypothesis, not tested) is that the agent needs more exploration time before it commits.

**14. Did the bins or the exploration function help method B?**
No. Coarse bins 0.0 lines, main bins 0.1, fine bins 0.0. Exploration function (B_explore_fn): 0.1 +- 0.2 lines and 28.1 pieces. All are close to zero. So the problem is not the bin size or the exploration rule. The table cannot learn to clear lines in 1000 episodes.

---

## 5. What happened in our runs

All 53 runs finished. The numbers below come from `results/summary.json` and the files in `results/`. Lines are the mean of 20 greedy games per seed, then mean +- std over 5 seeds. A game stops at 500 pieces, so the maximum is 200 lines.

**Main result.**
- A_main: 166.0 +- 55.9 lines, 430.2 +- 130.4 pieces.
- B_main: 0.1 +- 0.1 lines, 31.6 +- 0.6 pieces.
- Random: 0.0 lines, 19.3 pieces. Heuristic: 12.1 lines, 58.2 pieces.
- The std of the heuristic is 0 because it is deterministic and plays the same evaluation games.
- Four of the five A_main seeds end near the cap: 196.8, 185.9, 196.6, 196.1 lines. Seed 2 ends at 54.5.

**Surprise: shaping did not help.**
- Without shaping (A_default_reward): 194.2 +- 3.9 lines. Per seed: 196.1, 196.9, 196.0, 195.7, 186.5.
- With shaping (A_main): 166.0 +- 55.9. The default reward was better and more stable.
- Seed 2 of A_main learned slowly and not steadily. Its evaluation lines were 27.4 at episode 800, 97.5 at episode 900, and 59.95 at episode 1000 (final test: 54.5). The pieces were 101, 273, and 185 at the same points. Other seeds of A_main were above 140 lines at episode 800 and near 180 to 197 at episode 1000.
- Possible reasons are in question 12. They are hypotheses, not proofs.

**Epsilon decay.** Fast decay (20%) gave 53.3 +- 28.6 lines. Slow decay (65%) is much better. Per seed for fast decay: 110.4, 42.5, 36.6, 36.2, 40.9.

**Method B never clears lines.**
- Coarse bins 0.0, main bins 0.1, fine bins 0.0 lines. Exploration function: 0.1 +- 0.2 lines, 28.1 pieces.
- Probable reason (hypothesis): the table has to visit each key many times, and 1000 episodes of about 30 pieces each give very few updates (about 27 000 steps). It also does not generalise between keys. Changing the bins did not fix this.

**Sweep (2 seeds, 101 and 102).** alpha = 0.01: 7.8 lines. alpha = 0.1: 196.2. gamma = 0.9: 192.8. gamma = 0.99: 193.6. Main setting is alpha = 0.03, gamma = 0.95. Only a tiny alpha is clearly bad.

**Videos (A_main seed 5, the median seed, eval game seed 10000001).** The replay is a fresh greedy replay, so numbers may differ a little from `final_eval.csv` (ties are broken at random with a different rng state).
- Early (10% checkpoint): 0 lines, 29 pieces.
- Middle (50%): 56 lines, 167 pieces.
- Final: 195 lines, 500 pieces (it hit the cap).
- Other final (B_main seed 3): 0 lines, 27 pieces.
- Failure clip (A_main seed 5, game seed 10000003): 39 lines, 123 pieces. This game is the shortest of 20 fresh replays. In `final_eval.csv` the same agent on the same game seed has 198 lines and 500 pieces, so this clip is an unlucky replay, not a typical result.

**Time-lapse and the 50% dip.** Lines at checkpoints 0% to 100%: 0, 0, 4, 194, 196, 56, 193, 193, 195, 198, 195. The agent is good already at 30%. But at 50% it drops to 56 lines, then recovers. So learning is not monotone: a checkpoint can be worse than the one before. This is also why we keep several checkpoints and several seeds.

**Compute.** CPU: AMD Ryzen 7 5800HS (16 logical cores). We used 12 parallel worker processes. All 53 jobs took about 79 minutes of wall time (`results/tmp/run_all.log`). Average train time per run: 26.2 min for A, 6.2 min for B (`results/results_table.md`).
