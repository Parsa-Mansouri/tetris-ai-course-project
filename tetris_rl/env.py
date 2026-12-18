"""Environment setup: Tetris Gymnasium + grouped actions + our own placement features.

One agent action = "put the current piece in column x with r rotations" (40 actions).
For every action the env tells us what the board would look like AFTER that
placement (an "afterstate"). We turn each afterstate board into a small feature
vector f(s, a). The agents only ever see these feature vectors.

Why we compute features ourselves instead of using FeatureVectorObservation:
  1. The library returns an all-zero board for a placement that ends the game,
     so its features would describe a *perfect empty* board. We add a `topout`
     flag instead.
  2. The library features do not include "lines cleared by this placement".
"""
from __future__ import annotations

from typing import Any

import gymnasium as gym
import numpy as np
import tetris_gymnasium  # noqa: F401  (registers "tetris_gymnasium/Tetris")
from tetris_gymnasium.wrappers.grouped import GroupedActionsObservations

WIDTH = 10
HEIGHT = 20
PAD = 4  # the library pads the board with 4 cells (left, right and bottom)
N_ACTIONS = WIDTH * 4

# Order of the raw feature columns returned by placement_features().
FEATURE_NAMES = ["agg_height", "max_height", "holes", "bumpiness", "lines", "topout"]


def crop(board: np.ndarray) -> np.ndarray:
    """Remove the padding: (24, 18) raw board -> (20, 10) playing field."""
    return board[..., :-PAD, PAD:-PAD]


def board_features(boards: np.ndarray) -> np.ndarray:
    """Features of one or many cropped boards, shape (..., 20, 10) -> (..., 4).

    Returns [aggregate height, max height, holes, bumpiness] for each board.
    """
    filled = boards != 0  # True where a block is
    # Height of a column = 20 - index of its highest block (0 if column is empty).
    any_block = filled.any(axis=-2)
    top_index = np.argmax(filled, axis=-2)
    heights = np.where(any_block, HEIGHT - top_index, 0)
    agg_height = heights.sum(axis=-1)
    max_height = heights.max(axis=-1)
    # A hole = an empty cell with at least one block above it in the same column.
    block_above = np.cumsum(filled, axis=-2) > 0
    holes = (~filled & block_above).sum(axis=(-2, -1))
    bumpiness = np.abs(np.diff(heights, axis=-1)).sum(axis=-1)
    return np.stack([agg_height, max_height, holes, bumpiness], axis=-1).astype(np.float64)


def placement_features(grouped_boards: np.ndarray, current_board: np.ndarray) -> np.ndarray:
    """Raw features f(s, a) for all 40 placements, shape (40, 6). See FEATURE_NAMES.

    grouped_boards: (40, 24, 18) raw boards after each placement (from the wrapper).
    current_board:  (24, 18) raw board before placing the piece.
    """
    # The wrapper marks a game-ending placement with an all-zero board
    # (even the padding walls, which are normally 1, are zero).
    topout = (grouped_boards == 0).all(axis=(1, 2))
    after = crop(grouped_boards)
    feats = board_features(after)
    # Lines cleared: every placement adds 4 cells; each cleared line removes 10.
    cells_before = (crop(current_board) != 0).sum()
    cells_after = (after != 0).sum(axis=(1, 2))
    lines = np.rint((cells_before + 4 - cells_after) / WIDTH).clip(0, 4)
    lines[topout] = 0
    feats[topout] = 0.0
    return np.column_stack([feats, lines, topout.astype(np.float64)])


class FastGroupedActions(GroupedActionsObservations):
    """Same output as the library wrapper, only faster (speed only, no new logic).

    The library finds where a piece lands by moving it down one row at a time and
    testing for a collision each time (~430 collision tests per placement). We get
    the same landing row in one step: for every cell of the piece we look up the
    first occupied board row below it. tests/test_env.py checks that both versions
    give exactly the same boards and masks.
    """

    def observation(self, observation):
        tetris = self.env.unwrapped
        board = tetris.board
        n_rows = board.shape[0]
        # next_occ[r, c] = first row >= r in column c that is not empty
        # (the bottom padding rows are never empty, so it always exists).
        occupied = board != 0
        next_occ = np.full(board.shape, n_rows, dtype=np.int64)
        row_ids = np.arange(n_rows)[:, None].repeat(board.shape[1], axis=1)
        marked = np.where(occupied, row_ids, n_rows)
        next_occ = np.minimum.accumulate(marked[::-1], axis=0)[::-1]

        self.legal_actions_mask = np.ones(self.action_space.n)
        grouped = []
        t = tetris.active_tetromino
        for x_base in range(tetris.width):
            for r in range(4):
                if r > 0:
                    t = tetris.rotate(t)
                x = x_base + tetris.padding - t.matrix.shape[1] // 2
                cells_i, cells_j = np.nonzero(t.matrix)
                if np.any(x + cells_j < 0) or np.any(x + cells_j >= board.shape[1]):
                    # piece would stick out of the array: the library calls this illegal
                    self.legal_actions_mask[self.encode_action(x_base, r)] = 0
                    grouped.append(np.ones_like(observation["board"]))
                    continue
                # Library loop: y = 0; while not collision(y + 1): y += 1.
                # collision(y') is true when some cell (i, j) has board[y' + i, x + j] != 0,
                # so the first colliding y' >= 1 is min over cells of next_occ[i + 1, x + j] - i.
                first_hit = np.min(next_occ[cells_i + 1, x + cells_j] - cells_i)
                y = int(first_hit) - 1
                if self.collision_with_frame(t, x, y):
                    self.legal_actions_mask[self.encode_action(x_base, r)] = 0
                    grouped.append(np.ones_like(observation["board"]))
                elif tetris.collision(t, x, y):
                    grouped.append(np.zeros_like(observation["board"]))
                else:
                    grouped.append(tetris.clear_filled_rows(tetris.project_tetromino(t, x, y))[0])
            t = tetris.rotate(t)
        return np.array(grouped)


class TetrisPlacementEnv:
    """Small wrapper around the grouped Tetris env.

    reset(seed) -> (obs, info)
    step(action) -> (obs, reward, terminated, truncated, info)

    obs:  np.ndarray (40, 6) raw placement features, see FEATURE_NAMES.
    info: "action_mask" (40,) bool, legal placements;
          "board" (20, 10) int, current board (no falling piece);
          "state_features" (4,) features of the current board (for shaping Φ);
          "lines_cleared" lines cleared by the last step;
          "pieces" pieces placed so far in this episode.
    reward: the unmodified environment reward R (shaping is added in train.py).
    Truncation: the episode is cut after `piece_cap` placed pieces (our own cap,
    the library never truncates).
    """

    def __init__(self, piece_cap: int = 500, fast: bool = True):
        base = gym.make("tetris_gymnasium/Tetris")
        wrapper = FastGroupedActions if fast else GroupedActionsObservations
        self.env = wrapper(base, observation_wrappers=None)
        self.piece_cap = piece_cap
        self.pieces = 0

    @property
    def tetris(self):
        """The underlying Tetris object (board, active piece, colours)."""
        return self.env.unwrapped

    def _make_obs(self, grouped: np.ndarray, info: dict) -> tuple[np.ndarray, dict]:
        raw_board = self.tetris.board
        obs = placement_features(grouped, raw_board)
        board = crop(raw_board).copy()
        info = {
            "action_mask": np.asarray(info["action_mask"]).astype(bool),
            "board": board,
            "state_features": board_features(board),
            "lines_cleared": int(info.get("lines_cleared", 0)),
            "pieces": self.pieces,
            "piece_id": int(self.tetris.active_tetromino.id) if self.tetris.active_tetromino is not None else 0,
        }
        return obs, info

    def reset(self, seed: int | None = None) -> tuple[np.ndarray, dict[str, Any]]:
        # NOTE: the library only seeds the piece randomizer when seed > 0.
        if seed is not None and seed <= 0:
            raise ValueError("Tetris Gymnasium ignores seed <= 0; use seeds >= 1")
        self.pieces = 0
        grouped, info = self.env.reset(seed=seed)
        return self._make_obs(grouped, info)

    def step(self, action: int):
        grouped, reward, terminated, _, info = self.env.step(int(action))
        self.pieces += 1
        truncated = (not terminated) and self.pieces >= self.piece_cap
        obs, info = self._make_obs(grouped, info)
        return obs, float(reward), bool(terminated), bool(truncated), info

    def close(self) -> None:
        self.env.close()


def make_env(seed: int | None = None, piece_cap: int = 500) -> TetrisPlacementEnv:
    """Create the env. Call env.reset(seed=...) to seed the piece order."""
    return TetrisPlacementEnv(piece_cap=piece_cap)


def random_legal_action(mask: np.ndarray, rng: np.random.Generator) -> int:
    """Uniform random choice among legal placements."""
    return int(rng.choice(np.flatnonzero(mask)))
