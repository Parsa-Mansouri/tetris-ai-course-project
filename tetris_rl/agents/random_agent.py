"""Random baseline: pick a uniformly random legal action. No learning.

Update equation: none (the agent does not learn).
"""
from __future__ import annotations

import json

import numpy as np


class RandomAgent:
    epsilon = 0.0

    def __init__(self, cfg: dict, seed: int):
        self.rng = np.random.default_rng(seed)

    def act(self, obs, mask, greedy: bool = False) -> int:
        return int(self.rng.choice(np.flatnonzero(mask)))

    def update(self, obs, action, reward, next_obs, next_mask, terminal) -> float:
        return 0.0

    def end_episode(self) -> None:
        pass

    def save(self, path) -> None:
        with open(path, "w") as f:
            json.dump({"method": "random"}, f)

    def load(self, path) -> None:
        pass
