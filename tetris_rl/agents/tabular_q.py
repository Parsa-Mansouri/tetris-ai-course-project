"""Tabular Q-learning over afterstate keys. Lecture 08, slide 39.

key = phi(f(s,a))                          (binned features -> one table index)
sample = R + gamma * max_{a' legal} Q[phi(f(s',a'))]     (sample = R if terminal)
Q[key] <- (1 - alpha) * Q[key] + alpha * sample ;  N[key] += 1

Option exploration = "exploration_function" (Lecture 09, slide 8): use
f(u, n) = u + k/(n+1) both to choose the action and inside the max of the target.
Then epsilon = 0. Greedy evaluation always uses plain Q.
"""
from __future__ import annotations

import json

import numpy as np

from tetris_rl.agents.approx_q import _make_schedule, pick_greedy
from tetris_rl.features import bin_key, n_keys


class TabularQAgent:
    def __init__(self, cfg: dict, seed: int):
        self.cfg = cfg
        self.rng = np.random.default_rng(seed)
        self.gamma = float(cfg.get("gamma", 0.95))
        self.alpha = float(cfg.get("alpha", 0.1))
        self.bins = cfg["bins"]
        self.use_expl_fn = cfg.get("exploration", "epsilon_greedy") == "exploration_function"
        self.k = float(cfg.get("explore_k", 1.0))
        self.Q = np.zeros(n_keys(self.bins))
        self.N = np.zeros(n_keys(self.bins))
        self.schedule = _make_schedule(cfg)

    @property
    def epsilon(self) -> float:
        return 0.0 if self.use_expl_fn else self.schedule.value

    def keys(self, obs: np.ndarray) -> np.ndarray:
        """Table index of every one of the 40 afterstates."""
        return np.array([bin_key(row, self.bins) for row in np.asarray(obs)], dtype=int)

    def _explore_value(self, keys: np.ndarray) -> np.ndarray:
        """f(u, n) = u + k/(n+1)."""
        return self.Q[keys] + self.k / (self.N[keys] + 1.0)

    def act(self, obs, mask, greedy: bool = False) -> int:
        mask = np.asarray(mask, dtype=bool)
        keys = self.keys(obs)
        if greedy:
            return pick_greedy(self.Q[keys], mask, self.rng)
        if self.use_expl_fn:
            return pick_greedy(self._explore_value(keys), mask, self.rng)
        if self.rng.random() < self.epsilon:
            return int(self.rng.choice(np.flatnonzero(mask)))
        return pick_greedy(self.Q[keys], mask, self.rng)

    def update(self, obs, action, reward, next_obs, next_mask, terminal) -> float:
        key = bin_key(np.asarray(obs)[action], self.bins)
        if terminal:
            sample = float(reward)
        else:
            nk = self.keys(next_obs)
            vals = self._explore_value(nk) if self.use_expl_fn else self.Q[nk]
            sample = float(reward) + self.gamma * float(vals[np.asarray(next_mask, dtype=bool)].max())
        old = float(self.Q[key])
        self.Q[key] = (1 - self.alpha) * old + self.alpha * sample
        self.N[key] += 1
        return sample - old

    def end_episode(self) -> None:
        self.schedule.step()

    def save(self, path) -> None:
        data = {"method": "tabular_q", "k": self.schedule.k, "epsilon": self.epsilon,
                "Q": self.Q.tolist(), "N": self.N.tolist()}
        with open(path, "w") as fh:
            json.dump(data, fh)

    def load(self, path) -> None:
        with open(path) as fh:
            data = json.load(fh)
        self.Q = np.array(data["Q"], dtype=np.float64)
        self.N = np.array(data["N"], dtype=np.float64)
        self.schedule.k = int(data.get("k", 0))
