# Build brief for Claude Code: CMP4501 Tetris RL project

You are building a complete university reinforcement learning project from zero: Python agents, experiments, plots, videos, a README that acts as the report, and an explainer website in the latest Next.js. Read this whole file before you start. Work through the milestones in order and stop at each **CHECKPOINT** to show the team what you have.

---

## 0. Context

### What this is for, in plain words

This is a graded group project for a university AI course. Three 4th-year software engineering students must hand in a reinforcement learning (RL) project: pick a game environment, build at least two learning agents taught in the course, run proper experiments, and present the work. The project is worth 35% of the course grade.

What gets graded:
1. A **public GitHub repo** with the code.
2. The repo's **README.md, which is the full report** (there is no separate PDF anymore).
3. A **project website** that explains the project and shows the agent playing. The website **replaced the in-class presentation**, so it is the face of the project: the instructor will look at it to judge how well the team understands and presents its work.

The instructor said environment difficulty is part of the grading, and he named Tetris as a hard environment, so a clean, honest result on Tetris is worth more than a perfect result on an easy game. He cares about: correct MDP formulation, methods explained with math, experiments with several seeds, comparison against a random baseline, analysis of design choices, and failure cases.

Why the constraints in this brief exist:
- **Time:** the team has final exams on 22, 23 and 25 Dec, and the project is due 25 Dec 23:59. You do most of the building, and the students review and learn it.
- **Understanding:** every member must be able to explain every part. So: simple code, course notation, and a plain-English explainer doc. The students' English is not their first language, so write short, simple sentences in all docs.
- **Honesty:** AI use is allowed but must be declared, and every number must be real.
- **Exam overlap:** the AI final (22 Dec) covers MDPs and RL (Q-learning, TD learning, exploration, approximate Q-learning). Using exactly those methods and the lecture's notation means the project also helps the team revise.

### Facts

- Course: CMP4501 Introduction to AI and Expert Systems, Bahçeşehir University, Fall 2026. Instructor: Asst. Prof. Barış Özcan.
- Group 3: Parsa Mansouri (2356010), Mahri Durdyyeva (2354254), Kadircan Soysal (2101945).
- Environment: **Tetris Gymnasium** (`tetris_gymnasium/Tetris`), docs: https://max-we.github.io/Tetris-Gymnasium/
- Weight: 35% of the course grade.
- **Hard deadline: Fri 25 Dec 2026, 23:59 (Istanbul, UTC+3).** The instructor grades the repo exactly as it is at the deadline. Later commits are ignored. Aim to be fully done by Thu 24 Dec evening.
- No code exists yet.
- **Repo:** https://github.com/Parsa-Mansouri/tetris-ai-course-project (owner `Parsa-Mansouri`, repo `tetris-ai-course-project`). Clone it and build inside it. If it is not public yet, make it public (or remind the team) before the deadline.
- **Website URL (GitHub Pages):** https://parsa-mansouri.github.io/tetris-ai-course-project/
- The team has exams on 22, 23 and 25 Dec. They have little time, so code must be simple, runnable on a laptop CPU, and easy to explain.

## 1. What the instructor requires (do not drop any item)

From his Teams posts (18 Oct and 1 Dec) and his report template:

1. **The report is the README.md of a public GitHub repo.** No separate PDF. GitHub renders LaTeX with `$...$` and `$$...$$`.
2. The README must cover:
   1. Environment and problem: what the agent observes, its actions, the goal.
   2. Method: the approach, explained with equations.
   3. Reward and penalty design: what was changed or added, and why.
   4. Exploration: how the agent explores and how that changes during training.
   5. Experiments and comparisons, with plots.
   6. Results: final metrics and scores.
   7. Videos: short clips of the agent at different stages of training (early, middle, final).
   8. How to run: installation, and the commands to train and evaluate.
3. Also expected:
   - The problem written as an **MDP**: states S, actions A, transitions P, reward R, discount γ, termination. Say whether it is fully observable and whether it is deterministic or stochastic (piece order is random).
   - Compare **at least two methods covered in the course**.
   - Design choices explained: reward shaping, exploration schedule, state representation, hyperparameters and how they were chosen.
   - Results as **mean ± standard deviation over at least 5 random seeds**, with **learning curves** (mean line plus shaded ±1 std band), compared against a **random-agent baseline**.
   - Experiments that change **one factor at a time** to show the effect of design choices.
   - Why one method performed better, and **where the agent fails** (show a failure example).
   - Every equation defines its symbols. Every reported number says what it is (which metric, mean over how many seeds).
   - **Team contributions** table, and an **AI use declaration** (AI tools are allowed for this project, but must be declared).
4. **Website** (this replaces the class presentation): a project page in the style of research-paper project pages (examples he gave: https://nerfies.github.io, https://eureka-research.github.io, https://voyager.minedojo.org). It shows the agents playing, the results, and links to the report (README) and the repo.
5. Videos inside the README: GitHub only plays an .mp4 inline if it is dragged into the README editor on github.com (it then inserts a `user-attachments` link). Max 10 MB per video, so keep clips 10–20 s. Committing the .mp4 and linking it only gives a plain link. **You cannot do the drag-and-drop yourself.** Produce the clips, commit them under `media/`, and leave a clearly marked placeholder in the README where a human drags each one in (see Milestone 7).

## 2. Hard rules

1. **Never invent results.** Every number in the README and on the website must come from files your code produced (`results/`). Until those exist, use visible placeholders like `TBD (filled by scripts/make_report_assets.py)`.
2. **Use the course's notation** (Lectures 08–09, Berkeley CS188-style):
   - Q-learning (Lecture 08, slide 39): `sample = R(s,a,s') + γ max_a' Q(s',a')`, then `Q(s,a) ← (1−α) Q(s,a) + α·sample`.
   - Linear value functions (Lecture 09, slide 19): `Q_w(s,a) = w_1 f_1(s,a) + … + w_n f_n(s,a)`.
   - Approximate Q-learning update (Lecture 09, slide 20): `difference = [R(s,a,s') + γ max_a' Q(s',a')] − Q(s,a)`, then `w_i ← w_i + α · difference · f_i(s,a)`.
   - ε-greedy (Lecture 09, slide 5): with probability ε act randomly, otherwise act on the current policy; decay ε towards 0.
   - Exploration function (Lecture 09, slide 8): `f(u,n) = u + k/n`.
   - ε schedule from the report template: `ε_k = max(ε_min, ε_0 · d^k)`, k = episode index, d ∈ (0,1).
   - Potential-based shaping from the template: `F(s,a,s') = γΦ(s') − Φ(s)` (Ng, Harada, Russell 1999).
3. **Simple, readable Python.** NumPy only for the agents (no PyTorch needed). Short files, comments that explain the RL idea, type hints. The students must be able to explain every line.
4. **CPU only, laptop budget.** Total training for everything must fit in a few hours. Measure before scaling (Milestone 3).
5. **Reproducible:** every run takes a `--seed`. Seed NumPy, Python `random`, and the env (`env.reset(seed=...)`).
6. **Check the real API.** The Tetris Gymnasium docs are thin. Before writing wrappers code, inspect the installed package source (`python -c "import tetris_gymnasium, inspect; ..."`, or open the files in site-packages) and adapt. Do not trust any snippet in this file blindly.
7. Keep this brief in the repo as `docs/BRIEF.md`.

## 3. Environment facts (from the official docs, verify against installed code)

- Install: `pip install tetris-gymnasium`. Make: `gym.make("tetris_gymnasium/Tetris")`.
- Board 10 wide × 20 high by default. Episode ends when a new piece cannot spawn at the top. No truncation is mentioned, so **add your own cap** (for example 500 placed pieces) so good agents don't run forever, and document it as truncation in the MDP.
- Raw observation: dict with `board` (24×18), `active_tetromino_mask` (24×18), `holder` (4×4), `queue` (4×20). The board has 4 cells of padding.
- Raw actions: Discrete(8): 0 move_left, 1 move_right, 2 move_down, 3 rotate_clockwise, 4 rotate_counterclockwise, 5 hard_drop, 6 swap, 7 no-op.
- Default reward: alife +0.001 per step, clear_line +1, game_over −2.
- Wrapper `GroupedActionsObservations` (`tetris_gymnasium.wrappers.grouped`): one action = place the current piece in a column with 0–3 rotations. Discrete(width × 4) = 40 actions. The observation gets an extra leading dimension: one observation per action (what the board would look like after that placement). Illegal placements are in `info["action_mask"]`. Option `terminate_on_illegal_action` (default True): **always mask illegal actions** so they are never picked.
- Wrapper `FeatureVectorObservation` (`tetris_gymnasium.wrappers.observation`): features = height of each column, max height, number of holes, bumpiness. It can be passed to the grouped wrapper through its `observation_wrappers` argument so you get one feature vector per action.

## 4. Methods (decided: realistic for students, both from the course)

Use the grouped-actions + feature-vector setup for everything. Because each action's observation is the board after that placement, the features describe the state–action pair: `f(s,a)` = features of the resulting board.

### Method A: approximate Q-learning (linear), Lecture 09

- `Q_w(s,a) = Σ_i w_i f_i(s,a)` plus a bias feature.
- Features (keep it small and explainable, normalise each to roughly [0,1]): aggregate height (sum of column heights), max height, holes, bumpiness, lines cleared by this placement (if available; otherwise compute it from the board), bias = 1. You may drop the 10 per-column heights if they hurt learning; report what you used.
- Update exactly as Lecture 09 slide 20. Max over **legal** next actions only. On terminal transitions the target is just R.
- Hyperparameters to start: α = 0.01 (try 0.001–0.05), γ = 0.95–0.99. Pick by a small sweep and report how.

### Method B: tabular Q-learning on binned features, Lecture 08

- Discretise a few features of the resulting board into bins, for example holes {0,1,2,3+}, bumpiness {0–2, 3–5, 6–9, 10+}, max height {0–4, 5–9, 10–14, 15+}, lines cleared {0,1,2,3,4}. Define the discretisation as a function `φ: features → table index` and write it in the README.
- Because each action leads to its own resulting board, the table stores a value per discretised state–action key: `Q[φ(f(s,a))]`. Explain this clearly in the README (it is a tabular Q over afterstate keys).
- Update exactly as Lecture 08 slide 39.
- Story for the comparison: the table cannot generalise between keys it has not visited; the linear function can (Lecture 09, slide 13 "Generalizing across states").

### Baselines

1. **Random agent**: uniform over legal grouped actions.
2. **Simple hand rule** (optional but cheap): pick the legal placement with the fewest holes, ties broken by lowest aggregate height. Good reference point.

### Exploration

- Main runs: ε-greedy with `ε_k = max(ε_min, ε_0 · d^k)`; start ε_0 = 1.0, ε_min = 0.01, d chosen so ε reaches ε_min around 60–70% of training.
- Experiment: fast vs slow decay (two values of d).
- Optional experiment (Method B only, since it has visit counts): exploration function `f(u,n) = u + k/n` (Lecture 09 slide 8).

### Reward design

- Main runs use reward R' = R + F with potential-based shaping, `Φ(s) = −c_h · holes(s) − c_b · bumpiness(s)` (choose small c values, e.g. 0.1 and 0.02, and report them). Also report game-over penalty and line reward from the env.
- Experiment: default env reward vs shaped reward, everything else fixed.
- Always report **lines cleared** (unshaped) as the main metric so shaped and unshaped runs are comparable.

## 5. Metrics and evaluation

- Training log per episode: episode, return (shaped), env return (unshaped), lines cleared, pieces placed, ε, wall-clock seconds.
- Evaluation: every N training episodes and at the end, run the **greedy** policy (ε = 0) for 20 episodes on fixed evaluation seeds; log mean lines cleared and mean pieces placed.
- Final table: for each method and baseline, **mean ± std over 5 seeds** of final greedy lines cleared, pieces placed, and episodes to reach a threshold (define the threshold, e.g. first evaluation with mean ≥ 50% of that method's final score).
- Learning curves: x = training episode, y = lines cleared (moving average, window stated in the caption), mean over 5 seeds with ±1 std shaded.

## 6. Repo layout

```
tetris-ai-course-project/
  README.md                  # the report
  requirements.txt           # pinned versions you actually used
  docs/BRIEF.md              # this file
  docs/EXPLAIN.md            # plain-English walkthrough for the team (see M8)
  tetris_rl/
    env.py                   # make_env(seed, cap) with wrappers + action mask helpers
    features.py              # feature normalisation, binning φ, shaping Φ
    agents/random_agent.py
    agents/heuristic_agent.py
    agents/approx_q.py       # Method A
    agents/tabular_q.py      # Method B
    train.py                 # one run: --method --seed --episodes --config
    evaluate.py              # greedy evaluation of a saved checkpoint
    record.py                # mp4 clips + replay JSON for the website
  configs/*.yaml             # one file per run type, all hyperparameters live here
  scripts/run_all.sh         # every run used in the README, in order
  scripts/make_report_assets.py  # plots, results table, website data
  results/                   # CSV logs, checkpoints, summary JSON (commit the small files)
  media/                     # mp4 clips, plots (PNG + SVG)
  website/                   # Next.js app (Milestone 9)
  .github/workflows/pages.yml
```

## 7. Milestones

Dates are targets for the team. Today is Sat 19 Dec 2026.

### M1. Setup (Sat 19)
- Python 3.10+ venv, install `tetris-gymnasium`, `numpy`, `pandas`, `matplotlib`, `pyyaml`, `imageio[ffmpeg]`, `pillow`.
- Inspect the wrapper source. Write `env.py` and a smoke test: create the wrapped env, take random legal actions until game over, print shapes, action mask, and reward per step.
- Clone `https://github.com/Parsa-Mansouri/tetris-ai-course-project.git`, add `.gitignore` (venv, large checkpoints, `website/node_modules`, `website/.next`, `website/out`), first commit and push.

### M2. Agents (Sat 19 – Sun 20)
- Random, heuristic, Method A, Method B, all with the same interface: `act(obs, mask, greedy) -> action`, `update(...)`, `save/load`.
- Unit-test the update rules on a hand-made tiny example and check the numbers by hand (put this example in `docs/EXPLAIN.md`: it doubles as exam practice).
- **CHECKPOINT 1:** show one short training run of each method with its learning trend.

### M3. Pilot and budget (Sun 20)
- Time 200 episodes per method on this laptop. From that, choose the episode count so the full plan (below) fits in about 3–4 hours total. Write the chosen numbers and timings in `results/budget.md`.

### M4. Main experiments (Mon 21 – Tue 22, can run overnight)
Run with `scripts/run_all.sh`, 5 seeds each:
1. Random baseline, heuristic baseline (evaluation only).
2. Method A, main config.
3. Method B, main config.
Save checkpoints at 0%, ~10% (early), 50% (middle) and 100% (final) of training.

### M5. Design-choice experiments (Tue 22 – Wed 23)
One factor at a time, 5 seeds each if budget allows (else 3, and say so):
1. Method A: shaped vs default reward.
2. Method A: fast vs slow ε decay.
3. Method B: number of bins (coarse vs finer for one feature).
4. Optional: Method B ε-greedy vs exploration function.

### M6. Report assets (Wed 23)
`scripts/make_report_assets.py` builds, from `results/` only:
- `media/curves_main.png/.svg` (A vs B vs baselines), one plot per experiment in M5.
- `results/summary.json` and a Markdown results table.
- Website data in `website/public/data/` (see M9).
- Print every number it writes so a human can check it.

### M7. Videos (Wed 23)
- `record.py` loads the early, middle and final checkpoints of the better method (and the final of the other method) and records one greedy game each.
- Render frames yourself from the board array (crop the padding, draw coloured cells with Pillow) if `render_mode="rgb_array"` is not available. 10–20 s each, under 10 MB, save to `media/*.mp4`. Also make one **failure case** clip (the final agent losing; pick a game that ends early and describe why it failed).
- Export the same games as replay JSON for the website: `{ "label": "final", "method": "...", "frames": [{ "board": [[...20 rows of 10 ints...]], "lines": n, "piece": k }] }`. Keep each file small (sample frames per placement, not per raw step).
- In the README put, for each clip: `<!-- DRAG media/final.mp4 INTO THE GITHUB EDITOR HERE -->` plus a fallback link to the file.

### M8. README report (Wed 23 – Thu 24)
Sections, in this order:
1. Title, group 3, names + student numbers, links to website and repo, one-paragraph abstract with the main result as a number (from `summary.json`).
2. Environment and problem (with an image of the board).
3. MDP formulation, with a table: S, A, P, R, γ, termination and truncation (your piece cap), observability.
4. State representation: the features, normalisation, and the binning function φ.
5. Methods: Method A and Method B with equations in course notation, every symbol defined, a short pseudocode block each, and how they differ.
6. Reward and penalty design: R' = R + F, define Φ, constants, why.
7. Exploration: the ε schedule with its numbers and a small ε-vs-episode plot.
8. Baselines.
9. Experimental setup: hyperparameter table for both methods, how chosen, episodes, seeds, evaluation protocol, metrics, compute (CPU model, run time).
10. Results: main table (mean ± std, 5 seeds) + learning curves + what they show.
11. Analysis of design choices: one subsection per M5 experiment, plot + explanation.
12. Videos: early, middle, final, failure.
13. Discussion: why the better method won (link to generalisation), failure cases, limitations, what we'd try next.
14. Conclusion (one paragraph with numbers).
15. How to run: install, train one run, run everything, evaluate, record videos, build the website.
16. References: Sutton & Barto (2018); Watkins & Dayan (1992); Ng, Harada & Russell (1999); Tetris Gymnasium; CMP4501 lecture slides.
17. Team contributions table: leave the rows as `TBD by the team` with the three names.
18. AI use declaration table: tool = Claude Code (Anthropic), purpose = what you actually did; the review-and-responsibility sentence from the template: "We declare that we have reviewed the content generated by artificial intelligence, made the necessary revisions, and are responsible for the accuracy and academic integrity of the submitted work."; names; date and signatures `TBD by the team`.

Also write `docs/EXPLAIN.md`: a plain-English walkthrough of the whole project for the three students (English is not their first language: short sentences). One section per file, the hand-worked update example from M2, and 10 questions the instructor might ask, with short answers.

- **CHECKPOINT 2:** show README with all real numbers filled in.

### M9. Website (Wed 23 – Thu 24)

**Design process: no Figma, no separate design phase.** Design directly in code with these three skills. Load all three before writing any UI code:

1. **`/insta-ui`**: use it for the components and the build of the UI.
2. **`impeccable`**: use it for the quality bar: spacing, typography, polish, accessibility, and a final review pass of every page section.
3. **Anthropic's `frontend-design` skill**: use it for the visual direction: a distinct look grounded in the subject (Tetris, arcade, research project page), not a generic template.

How to combine them: frontend-design sets the direction, insta-ui builds it, impeccable checks and polishes it. If they disagree on look and feel, follow the skill whose area it is (as listed above). On content, data and accuracy, this brief always wins. After the build, do one review pass with impeccable on a phone-size and a desktop viewport and fix what it finds.

Tech:
- Latest Next.js: `npx create-next-app@latest website` (App Router, TypeScript, ESLint). Do not pin an old major version. Read the installed version's docs for anything version-specific.
- Static site for **GitHub Pages**: `output: 'export'` in `next.config`, `basePath` and `assetPrefix` set to `/tetris-ai-course-project`, `images: { unoptimized: true }`. Add `.github/workflows/pages.yml` that builds `website/` and deploys `website/out` with the official Pages actions. Add an empty `.nojekyll`.
- Math with KaTeX. Charts drawn from the JSON in `public/data/` (a light chart library or plain SVG). **No numbers hardcoded in components.** Everything comes from `public/data/*.json` written by `make_report_assets.py`.
- Mobile-first, fast, accessible (keyboard, reduced motion respected).

Page content, in this order:
1. **Hero:** project title, the three names, buttons to the Report (README) and Code (repo), and a **live replay** of the final agent playing on a Tetris board drawn in canvas, looping, with a lines counter. This is the "it plays" moment.
2. **The problem in plain words:** what Tetris asks the agent to do and why it's hard (huge state space, random pieces, delayed reward).
3. **From game to MDP:** S, A, P, R, γ shown visually; how grouped actions turn 8 tiny moves into 40 placements; what the features are (highlight holes and bumpiness on an example board).
4. **The two methods:** side by side, each with its update equation (KaTeX), a one-line idea, and what makes them different.
5. **Watch it learn:** replay player with tabs Early / Middle / Final (and the other method's final), play/pause, speed, and a scrubber.
6. **Results:** learning curves (mean ± std band), results table, baselines.
7. **What our design choices did:** one card per M5 experiment with its small chart and one-sentence finding.
8. **Where it fails:** the failure replay and an explanation.
9. **Team and links:** names, contributions (from the README once the team fills it), AI use note, links to README, repo, and course.

- **CHECKPOINT 3:** run `npm run build`, serve `website/out` locally, test on a phone-size viewport, then show the team.

### M10. Ship (Thu 24 evening, final check Fri 25 before 20:00)
1. Repo is **public**. README renders correctly on github.com (math, tables, images).
2. Pages deploy is green and the site opens at `https://parsa-mansouri.github.io/tetris-ai-course-project/`. In the repo settings, set Pages source to "GitHub Actions". Website link is at the top of the README.
3. A human drags the mp4 clips into the README editor on github.com (you cannot do this).
4. A human pastes `https://github.com/Parsa-Mansouri/tetris-ai-course-project` into the **GitHub link** cell of row 3 (group 3) in `CMP4501_Project_Groups_Fall2026.xlsx` on Teams.
5. Team fills contributions and the AI declaration.
6. Open the repo and site in a private browser window to confirm everything is visible without logging in.

## 8. Definition of done

- [ ] `scripts/run_all.sh` reproduces every number in the README.
- [ ] Two course methods + random baseline (+ heuristic), 5 seeds, mean ± std, learning curves.
- [ ] MDP table, equations with all symbols defined, reward shaping and exploration written mathematically.
- [ ] At least 3 one-factor design experiments with plots and explanations.
- [ ] Early, middle, final and failure clips; replay JSON for the website.
- [ ] README covers all 8 required sections plus the extra expectations in section 1.
- [ ] Website built with latest Next.js using the `/insta-ui`, `impeccable` and `frontend-design` skills, deployed on GitHub Pages, all numbers from data files.
- [ ] `docs/EXPLAIN.md` exists so every member can explain every part.
- [ ] Repo public, link in the Groups sheet, finished before 25 Dec 23:59.
