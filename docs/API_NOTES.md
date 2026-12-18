# Tetris Gymnasium: facts checked in the installed code

Checked by reading the source of `tetris-gymnasium==0.3.1` (with `gymnasium==1.4.0`, `numpy==2.5.5`). Where these notes and the online docs disagree, **the code wins**.

## Registration
- `gym.make("tetris_gymnasium/Tetris")` works only after `import tetris_gymnasium.envs`. Importing `tetris_gymnasium` alone does **not** register the env. `tetris_rl/env.py` handles this.

## Board
- The raw board is `(24, 18)` uint8: 20 rows + **4 padding rows at the bottom**, and 10 columns + **4 padding columns on each side**. There is **no padding at the top**.
- Cell values: `0` empty, `1` bedrock/padding, `2..8` = pieces **I, O, T, S, Z, J, L** (in that order).
- Crop: `board[:-4, 4:-4]` gives the `(20, 10)` playing field. Row 0 is the top.
- The piece order comes from a **7-bag randomizer** (each of the 7 pieces appears once per bag). The queue shows 4 pieces and the holder holds 1. We do not use the holder or the queue.

## Seeding
- `env.reset(seed=s)` re-seeds the piece randomizer **only if `s > 0`** (`if seed and seed > 0`). Seed `0` is silently ignored, so we always use seeds ≥ 1.

## Rewards (installed defaults, NOT the values on the docs site)
`RewardsMapping(alife=1, clear_line=1, game_over=0, invalid_action=-0.1)`, and the score code ignores `clear_line`:
- A normal placement gives `alife + score(lines)`, where `score(lines) = lines**2 * width = 10 * lines**2`. So: 0 lines → **+1**, 1 → **+11**, 2 → **+41**, 3 → **+91**, 4 → **+161**.
- A placement after which the next piece cannot spawn (game over) gives **0**.
- An illegal action gives −0.1 and ends the episode. We never take one, because we mask illegal actions.
- The library **never truncates**. We add our own cap (`piece_cap`).

## Grouped actions (`tetris_gymnasium.wrappers.grouped.GroupedActionsObservations`)
- `Discrete(40)`, where `action = x * 4 + r` (x = column 0..9, r = clockwise rotations 0..3).
- Observation: `(40, 24, 18)`, one raw board per action, **after** the drop and after full rows are cleared.
- `info["action_mask"]` is a float array of 0/1. Illegal (frame-collision) actions get a board of all **1**.
- A placement that ends the game gets a board of **all 0** (even the walls). If you fed it to `FeatureVectorObservation`, it would look like a perfect empty board. **This is why we compute our own features and add a `topout` flag.**
- `info["lines_cleared"]` (from the base env) is the number of lines the last step cleared.
- `FeatureVectorObservation` uses `board[active_tetromino_mask] = 0` with an integer mask, which indexes rows 0 and 1 instead of masking cells. We do not use it.

## Rendering
- `render_mode="rgb_array"` crashes on numpy 2.x (`astype(np.integer)` in `get_rgb`). We draw frames ourselves from the cropped board with Pillow (`tetris_rl/record.py`).

## Speed
- About 5.5 ms per placement on a Ryzen 7 5800HS. Most of that is the wrapper's Python loop over 40 placements.
