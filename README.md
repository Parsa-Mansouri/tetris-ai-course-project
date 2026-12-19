# Tetris with Reinforcement Learning: Approximate Q-learning vs Tabular Q-learning

**CMP4501 Introduction to Artificial Intelligence and Expert Systems, Fall 2026, Bahcesehir University. Group 3.**

| Member | Student number |
|---|---|
| Parsa Mansouri | 2356010 |
| Mahri Durdyyeva | 2354254 |
| Kadircan Soysal | 2101945 |

- Website: https://parsa-mansouri.github.io/tetris-ai-course-project/
- Repository: https://github.com/Parsa-Mansouri/tetris-ai-course-project
- PDF version of this report (same content, course LaTeX template): [report/CMP4501_Group3_Tetris_RL_Report.pdf](report/CMP4501_Group3_Tetris_RL_Report.pdf)

**Contents:** 1 Abstract, 2 Environment, 3 MDP, 4 State representation, 5 Methods, 6 Reward design, 7 Exploration, 8 Baselines, 9 Experimental setup, 10 Results, 11 Design choices, 12 Videos, 13 Discussion, 14 Conclusion, 15 How to run, 16 References, 17 Team contributions, 18 AI use declaration.

---

## 1. Abstract

Tetris is a hard environment for reinforcement learning (RL). The state space is huge, the pieces come in random order, and a bad placement (a hole) hurts the agent many moves later. We train an agent to play Tetris (10 x 20 board) in the `tetris-gymnasium` environment. We compare two methods from the course: **approximate Q-learning** with a linear value function (Lecture 09) and **tabular Q-learning** on binned features (Lecture 08). Both learn the value of the board *after* a placement (an afterstate). We use potential-based reward shaping, an epsilon-greedy schedule that decays with the episode number, and we compare against a random agent and a simple hand rule.

Main result: the best method is approximate Q-learning (Method A). It clears **166.0 $\pm$ 55.9** lines per game (mean $\pm$ std over 5 seeds, greedy policy, 20 evaluation games per seed, piece cap 500, so the maximum is 200 lines). The random agent clears **0.0** lines, the hand rule clears **12.1**, and tabular Q-learning (Method B) clears only **0.1 $\pm$ 0.1**. In the median seed, Method A plays up to the 500-piece cap. Reward shaping did not help in our runs: the default reward gave 194.2 $\pm$ 3.9 lines.

---

## 2. Environment and problem

- Package: `tetris-gymnasium` 0.3.1, environment id `tetris_gymnasium/Tetris`, with `gymnasium` 1.4.0 (Tetris Gymnasium, see References).
- The board has 10 columns and 20 rows. One of 7 pieces (I, O, T, S, Z, J, L) falls from the top. The goal is to place pieces so that full rows are cleared and the stack stays low. The game ends when a new piece cannot appear at the top.
- **Actions.** We use the wrapper `GroupedActionsObservations`. One action means "put the current piece in column x with rot clockwise rotations": `action = 4 * x + rot`, so there are 40 actions. Placements that do not fit are illegal. We always use the action mask, so the agent never takes an illegal action.
- **What the agent sees.** For each of the 40 actions, the board after that placement (full rows already removed). We turn each board into a small feature vector (Section 4).
- **Piece order.** The pieces come from a 7-bag randomizer, so the order is random.
- **Our own cap.** The library never truncates an episode. A good agent could play forever, so we stop an episode after **500 placed pieces** (truncation).

![An example board](media/board_example.png)

*Figure 1. An example board. Colours show the piece types.*

---

## 3. MDP formulation

| Part | Definition |
|---|---|
| States $S$ | The environment state: the 10 x 20 board, the current piece, the queue of next pieces (and the hidden 7-bag state). |
| Actions $A$ | 40 placements: $a = 4x + \mathrm{rot}$, with column $x \in \lbrace 0..9 \rbrace$ and rotation $\mathrm{rot} \in \lbrace 0..3 \rbrace$. In each state only the legal placements are allowed. |
| Transition $P(s' \mid s,a)$ | The piece is dropped in column $x$ with rotation $\mathrm{rot}$, full rows are removed, and the next piece is taken from the 7-bag. The board change is deterministic. The next piece is random (7-bag), so $P$ is **stochastic**. |
| Reward $R(s,a,s')$ | $+1$ for each placed piece, plus $10 \cdot \ell^2$ for $\ell$ cleared lines (0 lines: +1, 1: +11, 2: +41, 3: +91, 4: +161). The placement that ends the game gives $0$. |
| Discount $\gamma$ | 0.95 (config value; the sweep in Section 11.5 checks 0.9/0.95/0.99, outcome: $\gamma = 0.9$ gave 192.8 lines and $\gamma = 0.99$ gave 193.6 lines, mean over 2 sweep seeds; both are close to each other, so $\gamma$ matters little here). |
| Termination | The next piece cannot be placed at the top (game over). Terminal value is 0, so the target is just $R$. |
| Truncation | After 500 placed pieces (our `piece_cap`). Truncation is **not** terminal: the update still bootstraps from $s'$. |
| Opponent | None. This is a single-agent problem. |
| Observability | See below. |

**Observability, precisely.** The environment state contains the full board, the current piece and the queue, so the observation (board, current piece, queue) shows everything that matters for the current placement. Only the remaining 7-bag contents, which decide later pieces, are hidden. So the env is almost fully observable. Our *agent* sees far less. It only sees the afterstate features (Section 4): four numbers about the board after the placement, the lines cleared, and a topout flag. It does not see the exact board shape, the queue or the holder. So the agent works with a **partially observed state representation** (afterstate features only; a compressed one). Because of this, the process is not exactly Markov for the agent, and the best policy over these features can be worse than the best policy over the full state. This is a design choice that keeps learning fast on a laptop CPU.

**Objective.** The agent wants a policy that maximises the expected discounted return:

$$G_t = \sum_{k=0}^{\infty} \gamma^{k} r_{t+k+1}, \qquad 0 \le \gamma < 1$$

Here $G_t$ is the return from time step $t$, $r_{t+k+1}$ is the reward received $k+1$ steps after $t$, $k$ is the step offset in the sum, and $\gamma$ is the discount factor (rewards far in the future count less). The 500-piece cap makes every episode finite, so the sum has at most 500 non-zero terms.

**Size of the state space.** The full environment state has about $2^{200}$ possible board fillings (20 x 10 cells, each empty or full), times 7 possible current pieces, times the possible queue contents. This is far too big for a table. The agent's view is much smaller: 7 real-valued features for Method A, and 321 table keys for Method B (Section 4).

---

## 4. State representation

For each of the 40 actions we compute a raw feature row (from `tetris_rl/env.py`):

| Feature | Meaning | Raw range | Normalisation constant |
|---|---|---|---|
| `agg_height` | sum of the 10 column heights | 0..200 | 200 |
| `max_height` | highest column | 0..20 | 20 |
| `holes` | empty cells with a block above them | 0..~50 | 50 |
| `bumpiness` | $\sum_{i=1}^{9} \lvert h_i - h_{i+1} \rvert$ | 0..~100 | 100 |
| `lines` | lines cleared by this placement | 0..4 | 4 |
| `topout` | 1 if this placement ends the game, else 0 | 0 or 1 | none |
| bias | constant 1 (added for Method A only) | 1 | none |

**Why our own features?** For a game-over placement the library returns an all-zero board. That looks like a perfect empty board. So we compute our own features and add the `topout` flag. We do not use `FeatureVectorObservation`.

### Method A input

$f(s,a) = [\mathrm{aggh}/200,\ \mathrm{maxh}/20,\ \text{holes}/50,\ \text{bumpiness}/100,\ \text{lines}/4,\ \text{topout},\ 1]$ (7 numbers, `normalize` in `tetris_rl/features.py`).

Here aggh = agg_height and maxh = max_height.

### Method B input: the binning function $\phi$

Method B turns the raw features into one table index. Each feature is binned with `np.digitize(value, edges)`. The bin of value $v$ is the number of edges that are $\le v$.

| Feature | Edges (B_main) | Bins | Bin ranges |
|---|---|---|---|
| holes | [1, 2, 3] | 4 | 0, 1, 2, 3+ |
| bumpiness | [3, 6, 10] | 4 | 0-2, 3-5, 6-9, 10+ |
| max_height | [5, 10, 15] | 4 | 0-4, 5-9, 10-14, 15+ |
| lines | [1, 2, 3, 4] | 5 | 0, 1, 2, 3, 4 |

The bins are combined as a mixed-radix number, so there are $4 \cdot 4 \cdot 4 \cdot 5 = 320$ normal keys. **Topout key:** every placement with `topout = 1` maps to one extra reserved key (the last index, 320). So the table has **321 keys**. Without this key, a game-over placement would share a key with a normal placement and the agent could not learn to avoid it.

Variants used in the bin experiment (only the `max_height` edges change, everything else is equal to B_main):

| Config | `max_height` edges | Bins | Keys (incl. topout) |
|---|---|---|---|
| B_coarse_bins | [10] | 2 | 161 |
| B_main | [5, 10, 15] | 4 | 321 |
| B_fine_bins | [3, 6, 9, 12, 15, 18] | 7 | 561 |

---

## 5. Methods

Both methods learn from **afterstates**. After the agent picks a placement $a$ in state $s$, the board is fully known. The only random part is the next piece. So we score each placement by the features $f(s,a)$ of the board it creates. Notation follows the lectures: $s$ state, $a$ action, $s'$ next state, $R(s,a,s')$ reward, $\gamma \in [0,1)$ discount, $\alpha \in (0,1]$ learning rate.

### Method A: approximate Q-learning (linear), Lecture 09

Value function (Lecture 09, slide 19), with $n=7$ features:

$$Q_w(s,a) = \sum_{i=1}^{n} w_i f_i(s,a)$$

Here $w_i$ is the weight of feature $f_i$ (all start at 0). Update (Lecture 09, slide 20):

$$\text{difference} = \Big[ R(s,a,s') + \gamma \max_{a' \in A(s')} Q_w(s',a') \Big] - Q_w(s,a)$$

$$w_i \leftarrow w_i + \alpha \cdot \text{difference} \cdot f_i(s,a)$$

$A(s')$ is the set of **legal** actions in $s'$. If $s'$ is terminal the bracket is just $R(s,a,s')$.

```
initialise w = 0
for each training episode k:
    s = env.reset()
    repeat until terminated or truncated:
        choose a: epsilon-greedy over legal actions with Q_w(s,a) = w . f(s,a)
        take a, observe R, s'
        if shaping on: R <- R + gamma*Phi(s') - Phi(s)   (Phi(terminal)=0, Section 6)
        if terminal: target = R
        else:        target = R + gamma * max over LEGAL a' of Q_w(s',a')
        difference = target - Q_w(s,a)
        w_i <- w_i + alpha * difference * f_i(s,a)   for all i
        s = s'
    decay epsilon
```

### Method B: tabular Q-learning on binned features, Lecture 08

The table stores one number per key $\phi(f(s,a))$ (a Q-table over afterstate keys), and a visit count $N$ per key. Update (Lecture 08, slide 39):

$$\text{sample} = R(s,a,s') + \gamma \max_{a' \in A(s')} Q\big[\phi(f(s',a'))\big]$$

$$Q\big[\phi(f(s,a))\big] \leftarrow (1-\alpha) Q\big[\phi(f(s,a))\big] + \alpha \cdot \text{sample}$$

If $s'$ is terminal, $\text{sample} = R(s,a,s')$. All entries start at 0.

```
initialise Q[key] = 0, N[key] = 0 for all keys
for each training episode k:
    s = env.reset()
    repeat until terminated or truncated:
        choose a: epsilon-greedy over legal actions with value Q[phi(f(s,a))]
        take a, observe R, s'
        if shaping on: R <- R + gamma*Phi(s') - Phi(s)   (Phi(terminal)=0, Section 6)
        key = phi(f(s,a))
        if terminal: sample = R
        else:        sample = R + gamma * max over LEGAL a' of Q[phi(f(s',a'))]
        Q[key] <- (1 - alpha) * Q[key] + alpha * sample ;  N[key] += 1
        s = s'
    decay epsilon
```

Optional mode (experiment `explore_fn`, Lecture 09 slide 8): the agent acts greedily on $f(u,n) = u + k/(n+1)$ where $u = Q[\text{key}]$, $n = N[\text{key}]$, and $k$ is a constant (`explore_k`). The same $f$ is used inside the max of the target. In this mode $\varepsilon = 0$. (We use $n+1$ so that $n=0$ does not divide by zero.)

### How the methods differ

- **Method A** shares its 7 weights across all boards. A weight learned from one board is used on every other board. So it **generalises** to boards it has never seen (Lecture 09, slide 13, "Generalizing across states"). The price: it can only represent a linear value, so it cannot capture feature interactions.
- **Method B** has one separate number per key. It can represent any shape of value over its few bins, but a key that was never visited has no information, and it cannot share knowledge between neighbouring keys. The bins also throw away detail.

We do not claim in advance which one is better. The results are in Section 10.

### Worked example (also used in `tests/test_updates.py` and `docs/EXPLAIN.md`)

Method A: $w = [-0.5, -1.0, -2.0, -0.5, 2.0, -3.0, 1.0]$ and $f(s,a) = [0.30, 0.25, 0.04, 0.10, 0.25, 0, 1]$, so $Q(s,a) = 0.97$. Two legal next actions give $Q = 0.45$ and $Q = 0.50$ (an illegal third action with $Q = 3.0$ is ignored). With $R=1$, $\gamma = 0.95$, $\alpha = 0.01$: target $= 1 + 0.95 \cdot 0.50 = 1.475$, difference $= 0.505$, and for example $w_{bias} \to 1.00505$, $w_{lines} \to 2.0012625$. Tabular: $Q[\text{key}]=2.0$, $R=11$, best next value $5.0$, $\alpha=0.1$ gives $0.9 \cdot 2.0 + 0.1 \cdot 15.75 = 3.375$. Terminal cases: Method A uses target $= R = 1$. Tabular with $R=0$ gives $0.9 \cdot 2.0 + 0.1 \cdot 0 = 1.8$.

---

## 6. Reward and penalty design

**Environment reward $R$** (real values from the installed code, see `docs/API_NOTES.md`): $+1$ for every placed piece (staying alive), $+10 \ell^2$ for $\ell$ cleared lines, and $0$ for the placement that ends the game. The game-over penalty is therefore *implicit*: the agent loses all future +1 rewards. We report lines cleared (unshaped) as the main metric, so shaped and unshaped runs can be compared.

**Shaped reward** $R' = R + F$ with potential-based shaping (Ng, Harada & Russell, 1999):

$$F(s,a,s') = \gamma \Phi(s') - \Phi(s), \qquad \Phi(s) = -c_h \cdot \text{holes}(s) - c_b \cdot \text{bumpiness}(s)$$

Symbols: $\Phi(s)$ is the potential of board $s$ (higher is better), $c_h = 0.1$ weights holes, $c_b = 0.02$ weights bumpiness. For a terminal $s'$ we set $\Phi(s') = 0$.

Example: $s$ has 4 holes and bumpiness 10, so $\Phi(s) = -0.4 - 0.2 = -0.6$. $s'$ has 5 holes and bumpiness 8, so $\Phi(s') = -0.5 - 0.16 = -0.66$. Then $F = 0.95 \cdot (-0.66) - (-0.6) = -0.027$. If $s'$ is terminal, $F = 0.95 \cdot 0 + 0.6 = +0.6$.

**Why potential-based?** A shaping term of the form $\gamma\Phi(s') - \Phi(s)$ adds up (telescopes) over an episode. The discounted sum of the shaping terms is:

$$\sum_{t=0}^{T-1} \gamma^{t} F_t = \gamma^{T} \Phi(s_T) - \Phi(s_0)$$

Here $T$ is the last step and $s_T$ the last state. We set $\Phi(\text{terminal}) = 0$, so for an episode that ends by game over the sum is $-\Phi(s_0)$. The start state $s_0$ does not depend on the policy, so this is the **same for every policy**. At the 500-piece cap the end term is $\gamma^{500} \approx 7 \cdot 10^{-12}$ times $\Phi(s_T)$, which is negligible. Also, inside one state $s$ the term $\Phi(s)$ is the same for all actions we compare, so the argmax over actions does not change. So the **optimal policy stays the same** (Ng et al., 1999). We give the agent a denser hint ("holes and bumps are bad") without changing what is optimal. A hand-made bonus that is not potential-based could make the agent chase the bonus instead of clearing lines.

---

## 7. Exploration

We use epsilon-greedy (Lecture 09, slide 5): with probability $\varepsilon$ pick a uniformly random legal action, otherwise pick the legal action with the highest $Q$ (ties broken randomly). $\varepsilon$ decays with the episode number $k$:

$$\varepsilon_k = \max\big(\varepsilon_{\min},\ \varepsilon_0 \cdot d^{k}\big), \qquad d = \Big(\frac{\varepsilon_{\min}}{\varepsilon_0}\Big)^{\frac{1}{\rho \cdot N_{ep}}}, \quad d \in (0,1)$$

Symbols: $k$ is the episode index, $\varepsilon_0 = 1.0$ the start value, $d \in (0,1)$ the decay factor per episode, $\varepsilon_{\min} = 0.01$ the final value, $N_{ep}$ the number of training episodes, $\rho$ = reach_frac, the fraction of training after which $\varepsilon$ reaches $\varepsilon_{\min}$.

Main runs use reach_frac = 0.65 and 1000 episodes: $0.65 \cdot 1000 = 650$ episodes, so $d = 0.01^{1/650} \approx 0.99294$ (computed with Python). The fast-decay run uses reach_frac = 0.2: $d = 0.01^{1/200} \approx 0.97724$. The experiment `eps_decay` compares reach_frac 0.65 (slow) with 0.2 (fast).

![Epsilon vs episode](media/epsilon.png)

*Figure 2. Epsilon against episode for the two decay speeds (generated by `scripts/make_report_assets.py`).*

---

## 8. Baselines

1. **Random agent:** picks a uniformly random legal action.
2. **Hand rule (heuristic):** picks the legal placement with the fewest holes. Ties go to the lowest aggregate height, then the lowest action id. A game-over placement is chosen only if all legal placements end the game. This agent does not learn. It is a reference point.

---

## 9. Experimental setup

Values are read from `configs/*.yaml`. Pilot numbers are in `results/budget.md`, final numbers are in `results/summary.json`.

| Setting | Method A (A_main) | Method B (B_main) |
|---|---|---|
| Learner | linear approximate Q-learning | tabular Q-learning, 321 keys |
| Learning rate $\alpha$ | 0.03 | 0.1 |
| Discount $\gamma$ | 0.95 | 0.95 |
| Training episodes | 1000 | 1000 |
| $\varepsilon_0$, $\varepsilon_{\min}$, reach_frac | 1.0, 0.01, 0.65 | 1.0, 0.01, 0.65 |
| Decay $d$ | $0.01^{1/650} \approx 0.99294$ | $0.01^{1/650} \approx 0.99294$ |
| Piece cap | 500 | 500 |
| Shaping $c_h$, $c_b$ | 0.1, 0.02 | 0.1, 0.02 |
| Exploration | epsilon-greedy | epsilon-greedy (`explore_k = 1.0` for B_explore_fn only) |
| Random seeds | 5 (seeds 1-5) | 5 (seeds 1-5) |
| Evaluation | 20 greedy games, every 100 episodes (and at episode 0) | 20 greedy games, every 100 episodes (and at episode 0) |

**How hyperparameters were chosen.** First, short pilot runs on seed 1 (see `results/budget.md`) showed that Method A does not learn with the brief's starting step size: with 600 episodes it cleared only about 6 to 8 lines ($\alpha = 0.01$) or 0 lines ($\alpha = 0.001$), against 29.5 lines with $\alpha = 0.03$ (the $\alpha = 0.03$ pilot run was without shaping). The reason is that the features are scaled to about $[0,1]$ and each weight step is small. With $\alpha = 0.03$ it learned. So we set $\alpha = 0.03$ and 1000 episodes. Then a small sweep checked this choice, one factor at a time around $\alpha=0.03$, $\gamma=0.95$: $\alpha \in \lbrace 0.01, 0.1 \rbrace$ and $\gamma \in \lbrace 0.9, 0.99 \rbrace$ (`A_sweep_*`, figure `media/exp_sweep_A.png`). The sweep uses seeds **101 and 102 only**. Honest note: the pilot used seed 1, which is also a reported seed, but the pilot only fixed $\alpha$ and the training length. The $c_h$, $c_b$ and bin edges were set by hand (simple, small values). The tabular $\alpha = 0.1$ is the config default; a pilot with 0.3 was not clearly better.

**Evaluation protocol.**
- Greedy policy ($\varepsilon = 0$, no learning) for **20 fixed evaluation games**. Evaluation game $i$ ($i = 0, \dots, 19$) uses env seed `10000000 + i + 1`, the same for every method.
- An evaluation is done at episode 0, every **100 training episodes**, and at the end.
- Training episode $k$ of run seed $s$ uses env seed $s \cdot 100000 + k + 1$.
- **5 seeds (1 to 5)** for every method and baseline. The tables show mean $\pm$ std **over seeds** (std of the 5 per-seed means).

**Metrics.**
- *Lines cleared* per game (unshaped), the main metric.
- *Pieces placed* per game (max 500).
- *Episodes to threshold:* the first evaluation whose mean lines is at least 50% of that seed's final mean lines.
- *Training time* in minutes (CPU: AMD Ryzen 7 5800HS, 16 logical cores, no GPU). We ran 12 worker processes in parallel. All 53 runs took about 79 minutes of wall time (`results/tmp/run_all.log`). Mean training time per run: 26.2 minutes for Method A and 6.2 minutes for Method B (mean over 5 seeds, from `results/summary.json`). These times are measured while 12 runs shared the CPU, so a single run alone would be faster.
- Learning curves use a moving average of window 20 episodes, mean over seeds with a $\pm 1$ std band.

---

## 10. Results

All numbers: greedy policy, mean $\pm$ std over 5 seeds (each seed = mean of 20 evaluation games).

<!-- RESULTS_TABLE_START -->
| Method | Final lines (mean ± std) | Pieces placed (mean ± std) | Episodes to threshold | Train time (min) |
|---|---|---|---|---|
| Approximate Q-learning (linear) | 166.0 ± 55.9 | 430.2 ± 130.4 | 480 ± 223 | 26.2 |
| Tabular Q-learning (afterstate bins) | 0.1 ± 0.1 | 31.6 ± 0.6 | 900 ± 0 | 6.2 |
| Random agent | 0.0 ± 0.0 | 19.3 ± 0.5 | - | - |
| Heuristic (fewest holes) | 12.1 ± 0.0 | 58.2 ± 0.0 | - | - |

*Mean ± std over 5 seeds (std over the per-seed means, ddof=0), each seed scored on 20 greedy evaluation games. 5 seeds x 20 greedy eval games. Threshold: first evaluation whose mean lines >= 50% of that seed's final mean lines.*
<!-- RESULTS_TABLE_END -->

For Method B the threshold is defined only for seed 5, the one seed with final lines > 0. Seeds 1-4 ended at 0 lines, so 900 ± 0 comes from one seed and means little. For Method A, all 5 seeds count (they reach the threshold at episodes 300, 800, 700, 300 and 300).

![Learning curves](media/curves_main.png)

*Figure 3. Learning curves (lines cleared, moving average of 20 episodes, mean over 5 seeds, shaded ±1 std).*

What the curves show: the curves use training games, so they include random exploration. Method A starts to learn after about 200 episodes. Its moving average is 0.4 lines at episode 200, 12.7 at episode 300, 76.1 at episode 500, and 150.4 at episode 1000 (mean over 5 seeds). Its training curve keeps rising while $\varepsilon$ falls, because less exploration means fewer random mistakes. The greedy evaluation (every 100 episodes) jumps earlier: the mean over 5 seeds is 2.9 lines at episode 200 and 117.5 at episode 300. Method B stays flat near 0 lines for all 1000 episodes (0.1 at the end), which is only a little above the random agent (0.0 lines, 19.3 pieces). The hand rule is a flat reference at 12.1 lines. In the greedy evaluation, Method A passes it between episode 200 and episode 300. The wide band for Method A comes from seed 2, which learned slowly (greedy evaluation 27.4 lines at episode 800) and ended at 54.5 lines, while the other 4 seeds ended at 185.9 to 196.8 lines.

---

## 11. Analysis of design choices

One factor changes at a time. Each run uses 5 seeds. Findings (final greedy lines, mean $\pm$ std over 5 seeds unless noted):
- Default reward (no shaping) beat shaped reward: 194.2 $\pm$ 3.9 against 166.0 $\pm$ 55.9.
- Slow epsilon decay beat fast decay: 166.0 against 53.3 $\pm$ 28.6.
- The number of bins did not matter for Method B: all variants stayed near 0 lines.
- The exploration function did not help Method B: 0.1 $\pm$ 0.2 lines.
- Step size $\alpha$ matters a lot for Method A. $\gamma$ matters little (sweep, 2 seeds only).

### 11.1 Reward shaping (A_main vs A_default_reward)
Factor: `reward.shaped` true or false.

![Reward shaping](media/exp_reward_shaping.png)

Result: without shaping (`A_default_reward`) the agent cleared **194.2 $\pm$ 3.9** lines and 5 of 5 seeds ended between 186.5 and 196.9 lines (mean $\pm$ std over 5 seeds, 20 greedy games each). With shaping (`A_main`) it cleared **166.0 $\pm$ 55.9** lines. So in our runs shaping did **not** help. It made the result less stable. Seed 2 of `A_main` learned slowly: its greedy evaluation was 27.4 lines at episode 800, 97.5 at episode 900, and 60.0 at episode 1000, and its final evaluation was 54.5 lines. The other 4 shaped seeds ended at 185.9 to 196.8 lines. Default reward also learned faster on average: the greedy mean over 5 seeds at episode 200 was 64.0 lines, against 2.9 with shaping.

Explanation (our hypothesis, we did not test it): the environment already gives +1 reward for each placed piece, which is a strong survival signal. The shaping term $F = \gamma \Phi(s') - \Phi(s)$ adds more signal, but it can also add noise. On a game-over step $\Phi$ of the terminal state is 0, so $-\Phi(s)$ becomes a bonus when the old board was bad (many holes and a bumpy surface). This can make a risky ending look less bad. Shaping may also need a different step size than $\alpha = 0.03$. Our test cannot say which of these reasons is true.

### 11.2 Epsilon decay speed (A_main vs A_fast_decay)
Factor: reach_frac 0.65 or 0.2.

![Epsilon decay](media/exp_eps_decay.png)

Result: with the slow schedule (`A_main`, reach_frac 0.65) the agent cleared **166.0 $\pm$ 55.9** lines. With the fast schedule (`A_fast_decay`, reach_frac 0.2) it cleared **53.3 $\pm$ 28.6** lines (mean $\pm$ std over 5 seeds, 20 greedy games each). Slow decay is clearly better. The greedy mean at episode 1000 is 49.4 lines for fast decay (the 53.3 above is the final evaluation).

Possible explanation (hypothesis, not tested): with fast decay, $\varepsilon$ reaches 0.01 after only 200 episodes. After that the agent explores almost nothing, and it may see fewer different boards while the weights are still bad. With slow decay the agent explores for 650 episodes and finds good placements first. The weight update uses the max over the next afterstates, so it needs good data about many boards.

### 11.3 Number of bins (B_coarse_bins vs B_main vs B_fine_bins)
Factor: `max_height` bin edges ([10], [5,10,15], [3,6,9,12,15,18]).

![Bins](media/exp_bins.png)

Result: all three bin settings stayed near zero. `B_coarse_bins` gave **0.04 $\pm$ 0.08** lines, `B_main` gave **0.07 $\pm$ 0.14**, and `B_fine_bins` gave **0.0 $\pm$ 0.0** (mean $\pm$ std over 5 seeds, 20 greedy games each). The differences are far smaller than the spread, so we cannot say that one setting is better.

Possible explanation (hypothesis, not tested): the table learns only for keys that it has visited. We checked one part of this: in the checkpoint `ckpt_100.json` of `B_main`, only 36 to 38 of the 321 keys have a visit count above 0. With 1000 episodes and about 30 pieces per episode, a table agent sees few boards, and almost all of them lose in about 30 pieces. Finer bins make more keys, so each key gets fewer visits. Coarser bins lose more detail. We think neither fixes the real problem: the table never finds a way to clear lines, so there is no good reward to spread around.

### 11.4 Exploration function (B_main vs B_explore_fn)
Factor: epsilon-greedy or $f(u,n) = u + k/(n+1)$.

![Exploration function](media/exp_explore_fn.png)

Result: the exploration function $f(u,n) = u + k/(n+1)$ (`B_explore_fn`) gave **0.1 $\pm$ 0.2** lines and 28.1 pieces, against **0.1 $\pm$ 0.1** lines for epsilon-greedy `B_main` (mean $\pm$ std over 5 seeds, 20 greedy games each). There is no real difference. The final pieces were 28.1 for `B_explore_fn` and 31.6 for `B_main`, which is even a little lower.

Possible explanation (hypothesis, not tested): the bonus $k/(n+1)$ pushes the agent to try rarely visited keys. But the main problem of Method B is not a lack of tries. The table keys are about board features, and a good placement and a bad placement may often fall in the same key, so extra visits may not give a better estimate of what to do.

### 11.5 Hyperparameter sweep for Method A
Factor: $\alpha$ and $\gamma$ (sweep seeds 101, 102 only).

![Sweep A](media/exp_sweep_A.png)

Result (2 seeds only: 101 and 102, so treat this as a rough check; final greedy lines, mean over 2 seeds): $\alpha = 0.01$ gave **7.8** lines, $\alpha = 0.1$ gave **196.2**, $\gamma = 0.9$ gave **192.8**, and $\gamma = 0.99$ gave **193.6**. The main setting ($\alpha = 0.03$, $\gamma = 0.95$) is not part of this 2-seed sweep, because it uses seeds 1 to 5.

Possible explanation (hypothesis, not tested): the features are scaled to about $[0,1]$, so with $\alpha = 0.01$ the weights move too slowly in 1000 episodes. A larger $\alpha$ of 0.1 worked well and reached almost the cap of 200 lines. The two $\gamma$ values gave nearly the same result, so the discount is not sensitive here. Our main choice $\alpha = 0.03$ is therefore not the best one we tried. $\alpha = 0.1$ looks better, but we did not run it with 5 seeds.

---

## 12. Videos

Clips of the best method at different stages of training (greedy policy). Each clip is shown as an animated GIF so it plays directly on GitHub. The same clip as an mp4 is linked under it. One frame is one placed piece. The GIFs are made from the mp4s by `scripts/make_gifs.py`.

**Download all videos as one zip, with plain-English file names:** [Tetris-RL-Videos.zip](https://github.com/Parsa-Mansouri/tetris-ai-course-project/raw/main/media/Tetris-RL-Videos.zip)

**Early (10% of training)**

![Early clip](media/clip_early.gif)

MP4: [clip_early.mp4](media/clip_early.mp4). Game numbers: 0 lines, 29 pieces (A_main seed 5, the median seed, checkpoint at 10% of training, evaluation game seed 10000001). The best method after 10% of training.

**Middle (50% of training)**

![Middle clip](media/clip_middle.gif)

MP4: [clip_middle.mp4](media/clip_middle.mp4). Game numbers: 56 lines, 167 pieces (same seed and game, checkpoint at 50%). The best method after 50% of training.

**Final (100% of training)**

![Final clip](media/clip_final.gif)

MP4: [clip_final.mp4](media/clip_final.mp4). Game numbers: 195 lines, 500 pieces (same seed and game, final checkpoint). The game ended at the piece cap, not by losing. The best method at the end of training.

**Long game (1000 pieces, extra test)**

![Long game clip](media/clip_long_1000.gif)

MP4: [clip_long_1000.mp4](media/clip_long_1000.mp4). This is an extra test outside the main protocol. Training and evaluation stop a game at 500 pieces. Here we raised the cap to 1000 pieces and let the final A_main seed 1 agent play one greedy game (game seed 10000001). It placed all 1000 pieces without losing and cleared 399 lines. 1000 pieces give at most 400 lines (each piece has 4 cells, a line has 10 cells). We also raised the cap to 10000 pieces for 3 games (game seeds 10000001 to 10000003, no video). The agent placed all 10000 pieces in every game and cleared 3996 lines each time (at most 4000 are possible). So the 500-piece cap, not the agent, limits the scores in Section 10. The numbers are saved in `results/long_game.json`. Reproduce with `python scripts/record_long_game.py --run A_main --seed 1 --pieces 1000 --replay --survival-cap 10000`.

**Other method, final**

![Other method, final clip](media/clip_other_final.gif)

MP4: [clip_other_final.mp4](media/clip_other_final.mp4). Game numbers: 0 lines, 27 pieces (B_main seed 3, final checkpoint, same evaluation game seed 10000001). The other method at the end of training, for comparison.

**Failure case**

![Failure case clip](media/clip_failure.gif)

MP4: [clip_failure.mp4](media/clip_failure.mp4). The shortest of 20 fresh greedy replays of the final A_main seed 5 agent on game seed 10000003: 39 lines, 123 pieces. This is not a typical game. In `final_eval.csv` the same agent on the same game seed (so the same piece order) cleared 198 lines and placed 500 pieces, and all 20 final evaluation games of seed 5 reached the 500-piece cap. The big difference comes from random tie-breaking between equal moves (a different random state in the replay), not from the pieces. We picked the shortest replay on purpose to show a failure.

Why it failed (we looked at the last frames of the replay with a script): holes were not the problem. The board had only 3 holes at the end. The problem was a tall, uneven stack. Around piece 100 the column heights were 2, 6, 7, 10, 10, 7, 9, 10, 8, 3. By piece 123 they were 0, 5, 10, 17, 19, 19, 19, 7, 4, 5 on a board that is 20 rows high. Column 9 stayed empty (height 0) from piece 102 to piece 116, like a deep well, and the middle columns grew to height 19, so new pieces could not be placed any more. Column 0 was empty only in the last 7 pieces (117 to 123). The agent stacked on the middle and did not bring the heights down by clearing lines (lines stayed at 34 from piece 102 to 111, 10 pieces with no clear, and at 38 from piece 112 to 116). This one bad game came from the random tie-breaking in this replay, not from a hard piece order. A possible reason for the weakness (hypothesis, not tested): the agent saw few tall boards in training, so it did not learn how to bring a tall stack down.

**Time-lapse (all checkpoints in one video)**

![Time-lapse clip](media/clip_timelapse.gif)

MP4: [clip_timelapse.mp4](media/clip_timelapse.mp4). The same evaluation game played by the A_main seed 5 agent at 11 checkpoints, from 0% to 100% of training. Lines cleared at the checkpoints 0% to 100%: 0, 0, 4, 194, 196, 56, 193, 193, 195, 198, 195. Learning is not monotone: the 50% checkpoint has a dip (56 lines) between 196 and 193. Replay numbers are a fresh greedy replay and can differ from `final_eval.csv`. For most clips the difference is small, but for the failure clip it is large (39 lines against 198 lines), because that clip is the shortest of 20 replays.

---

## 13. Discussion

- **Why one method did better:** Method A cleared 166.0 $\pm$ 55.9 lines and Method B cleared 0.1 $\pm$ 0.1 lines (mean $\pm$ std over 5 seeds). Possible explanation (hypothesis, not tested): generalisation (Lecture 09, slide 13). A linear function $Q_w(s,a) = \sum_{i} w_i f_i(s,a)$ shares its weights across all boards. When the agent learns that holes are bad on one board, this helps on every board. The table of Method B (321 keys in `B_main`) updates only the key that was visited, so each key must learn on its own, and the keys that matter for clearing lines are rarely reached. Method B also loses information in the bins. With about 30 pieces per game, it gets little data from good boards. Method A learns a good rule from the same data.
- **Failure cases:** (1) Method B fails in all its variants (4 variants, 5 seeds each): the best mean is 0.12 lines (`B_explore_fn`). (2) Method A seed 2 with shaping (54.5 lines) learned late and dropped in the last 100 episodes (97.5 lines at episode 900, 60.0 at episode 1000), which gives the large std of 55.9. (3) In the failure clip (the shortest of 20 fresh replays), A_main seed 5 reached a stack of height 19 with only 3 holes and lost after 39 lines. In `final_eval.csv` the same game seed gave 198 lines, so this clip is a rare bad game. Details are in Section 12. Also, learning is not monotone: in the time-lapse the 50% checkpoint cleared 56 lines, between 196 and 193.
- **Limitations (general):**
  - The agent sees only a few board features, so it cannot tell two different boards with the same features apart (partial state representation).
  - Method A is linear, so it cannot model feature interactions. Method B loses detail in the bins.
  - We use grouped placements, so the agent does not learn to slide or rotate a piece in the air, and it does not use the hold slot or the queue.
  - Piece cap 500 means we measure play up to 500 pieces only. This is a ceiling of 200 lines (500 pieces x 4 cells / 10 columns). Most good runs are near this ceiling (for example the default-reward run: 194.2 ± 3.9 lines; 4 of 5 A_main seeds: about 186 to 196.8 lines), so the cap limits what we can measure: we cannot tell a good agent from a very good one.
  - The step size $\alpha = 0.03$ was tuned on a pilot with seed 1, which is also a reported seed. The sweep has only 2 seeds (101, 102), and it shows that $\alpha = 0.1$ would probably have been better.
  - Shaping hurt in our runs (166.0 against 194.2 lines), although it is meant to help. We did not test why, so our explanation in Section 11.1 is only a hypothesis.
  - 5 seeds give a rough estimate of the spread. A small CPU budget limits the number of episodes.
- **What we would try next:** richer features (for example column heights, wells), a small neural network (DQN), using the next piece in the state, and tuning $c_h$ and $c_b$.

---

## 14. Conclusion

Approximate Q-learning with a linear value function was the best method. It cleared 166.0 $\pm$ 55.9 lines and placed 430.2 $\pm$ 130.4 pieces per game (mean $\pm$ std over 5 seeds, 20 greedy games per seed, piece cap 500). Four of five seeds reached 185.9 to 196.8 lines, close to the cap of 200. Tabular Q-learning cleared 0.1 $\pm$ 0.1 lines, the random agent 0.0, and the hand rule 12.1. The linear method generalises across boards, and the table does not. Among the design choices, a slow epsilon decay mattered a lot (166.0 against 53.3 lines), and a larger step size helped (196.2 lines for $\alpha = 0.1$ against 7.8 for $\alpha = 0.01$, 2 sweep seeds). Surprisingly, reward shaping did not help: the default reward gave 194.2 $\pm$ 3.9 lines and was more stable. The number of bins and the exploration function did not change the result of the table method. The main limits are the piece cap, the small number of seeds, and tuning on seed 1.

---

## 15. How to run

**Install** (Python 3.10+, CPU only):

```bash
python -m venv .venv
# Windows:  .venv\Scripts\activate        Linux/macOS:  source .venv/bin/activate
pip install -r requirements.txt
```

**Train one run** (results go to `results/<name>/seed<s>/`):

```bash
python -m tetris_rl.train --config configs/A_main.yaml --seed 1 [--episodes N] [--out results]
```

**Evaluate a baseline** (writes `final_eval.csv`, `config.yaml`, `timing.json`):

```bash
python -m tetris_rl.evaluate --config configs/random.yaml --seed 1 [--out results]
```

**Evaluate a saved checkpoint** (prints mean/std lines and pieces):

```bash
python -m tetris_rl.evaluate --checkpoint results/A_main/seed1/ckpt_100.json --config configs/A_main.yaml [--episodes 20]
```

**Run all experiments** (reads `configs/runs.yaml`, skips finished runs):

```bash
python scripts/run_all.py [--workers 12] [--only A_main,B_main] [--episodes-scale 0.1] [--out results]
```

**Everything in one command** (runs all, then makes the tables and plots, then records the videos):

```bash
bash scripts/run_all.sh
```

**Make the report assets** (summary, plots, and fills the tables in this README):

```bash
python scripts/make_report_assets.py [--results results] [--media media] [--web website/public/data] [--readme README.md]
```

**Record the videos and replay files:**

```bash
python -m tetris_rl.record [--results results] [--summary results/summary.json] [--media media] [--web website/public/data]
python scripts/make_gifs.py                                   # GIF copies of the clips for this README
python scripts/record_long_game.py --run A_main --seed 1 --pieces 1000 --replay --survival-cap 10000   # extra long game + survival test
```

**Build the website** (in the `website/` folder; see `website/README` if present):

```bash
cd website
npm install
npm run build
```

---

## 16. References

- Sutton, R. S. and Barto, A. G. (2018). *Reinforcement Learning: An Introduction*, 2nd edition. MIT Press.
- Watkins, C. J. C. H. and Dayan, P. (1992). Q-learning. *Machine Learning*, 8, 279-292.
- Ng, A. Y., Harada, D. and Russell, S. (1999). Policy invariance under reward transformations: theory and application to reward shaping. *ICML*.
- Tetris Gymnasium (Maximilian Weichart and contributors). https://github.com/Max-We/Tetris-Gymnasium , docs: https://max-we.github.io/Tetris-Gymnasium/
- CMP4501 lecture slides: Lecture 08 (Q-learning, slide 39) and Lecture 09 (epsilon-greedy slide 5, generalisation slide 13, exploration functions slide 8, approximate Q-learning slides 19-20).

---

## 17. Team contributions

| Member | Student number | Contribution |
|---|---|---|
| Parsa Mansouri | 2356010 | Led the implementation: the environment wrapper and board features, Method A (approximate Q-learning), and the training, evaluation and experiment pipeline. Maintained the GitHub repository and built the project website. |
| Mahri Durdyyeva | 2354254 | Method B (tabular Q-learning on binned features), the reward shaping and exploration design, and the design-choice experiments (shaping, $\varepsilon$ decay, bins, exploration function). Wrote the MDP formulation and the Analysis of Design Choices sections. |
| Kadircan Soysal | 2101945 | The baselines (random agent and hand rule), the agent videos including the long-game and failure clips, and the Introduction, Discussion and Conclusion sections. |

---

## 18. AI use declaration

| Item | Entry |
|---|---|
| AI tool(s) used | Claude Code (Anthropic) |
| Purpose of use | Writing code, the experiments pipeline, and drafts of the report and the website, under the team's direction. |
| Review and responsibility | We declare that we have reviewed the content generated by artificial intelligence, made the necessary revisions, and are responsible for the accuracy and academic integrity of the submitted work. |
| Students' full names | Parsa Mansouri, Mahri Durdyyeva, Kadircan Soysal |
| Date and signatures | TBD by the team |
