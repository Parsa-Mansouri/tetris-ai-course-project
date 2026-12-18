"""Heuristic baseline: a fixed rule, no learning.

Rule: among legal placements take the one with the fewest holes; break ties by the
lowest aggregate height, then the lowest action id. A placement that ends the game
(topout) is chosen only if every legal placement ends the game.

Update equation: none (the agent does not learn).
"""
from __future__ import annotations

import json

import numpy as np


class HeuristicAgent:
    epsilon = 0.0

    def __init__(self, cfg: dict, seed: int):
        self.rng = np.random.default_rng(seed)  # kept for the common interface

    def act(self, obs, mask, greedy: bool = False) -> int:
        obs = np.asarray(obs)
        legal = np.flatnonzero(mask)
        safe = legal[obs[legal, 5] < 0.5]  # legal and not topout
        cand = safe if len(safe) > 0 else legal
        # lexsort: last key is the main key. Order: holes, agg_height, action id.
        order = np.lexsort((cand, obs[cand, 0], obs[cand, 2]))
        return int(cand[order[0]])

    def update(self, obs, action, reward, next_obs, next_mask, terminal) -> float:
        return 0.0

    def end_episode(self) -> None:
        pass

    def save(self, path) -> None:
        with open(path, "w") as f:
            json.dump({"method": "heuristic"}, f)

    def load(self, path) -> None:
        pass
