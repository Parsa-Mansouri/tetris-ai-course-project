"""Approximate (linear) Q-learning. Lecture 09, slides 19-20.

Q(s,a) = sum_i w_i * f_i(s,a)             (f = 7 normalised afterstate features)
difference = [ R + gamma * max_{a' legal} Q(s',a') ] - Q(s,a)
w_i <- w_i + alpha * difference * f_i(s,a)
If s' is terminal the target is just R (no bootstrap).
Exploration: epsilon-greedy, eps_k = max(eps_min, eps_0 * d^k).
"""
from __future__ import annotations

import json

import numpy as np

from tetris_rl.features import EpsilonSchedule, decay_rate, normalize


def _make_schedule(cfg: dict) -> EpsilonSchedule:
    e = cfg.get("epsilon", {"start": 1.0, "min": 0.01, "reach_frac": 0.65})
    d = decay_rate(e["start"], e["min"], e["reach_frac"], cfg.get("episodes", 300))
    return EpsilonSchedule(e["start"], e["min"], d)


def pick_greedy(values: np.ndarray, mask: np.ndarray, rng: np.random.Generator) -> int:
    """argmax over legal actions; ties broken at random."""
    v = np.where(mask, values, -np.inf)
    best = np.flatnonzero(v == v.max())
    return int(rng.choice(best))


class ApproxQAgent:
    def __init__(self, cfg: dict, seed: int):
        self.cfg = cfg
        self.rng = np.random.default_rng(seed)
        self.gamma = float(cfg.get("gamma", 0.95))
        self.alpha = float(cfg.get("alpha", 0.01))
        self.w = np.zeros(7)  # weights start at 0
        self.schedule = _make_schedule(cfg)

    @property
    def epsilon(self) -> float:
        return self.schedule.value

    def q_values(self, obs: np.ndarray) -> np.ndarray:
        """Q(s,a) for all 40 actions."""
        return normalize(obs) @ self.w

    def act(self, obs, mask, greedy: bool = False) -> int:
        mask = np.asarray(mask, dtype=bool)
        if not greedy and self.rng.random() < self.epsilon:
            return int(self.rng.choice(np.flatnonzero(mask)))
        return pick_greedy(self.q_values(obs), mask, self.rng)

    def update(self, obs, action, reward, next_obs, next_mask, terminal) -> float:
        f = normalize(obs)[action]
        q_sa = float(f @ self.w)
        if terminal:
            target = float(reward)
        else:
            q_next = self.q_values(next_obs)
            target = float(reward) + self.gamma * float(q_next[np.asarray(next_mask, dtype=bool)].max())
        difference = target - q_sa
        self.w = self.w + self.alpha * difference * f
        return float(difference)

    def end_episode(self) -> None:
        self.schedule.step()

    def save(self, path) -> None:
        data = {"method": "approx_q", "w": self.w.tolist(), "k": self.schedule.k,
                "epsilon": self.epsilon}
        with open(path, "w") as fh:
            json.dump(data, fh, indent=1)

    def load(self, path) -> None:
        with open(path) as fh:
            data = json.load(fh)
        self.w = np.array(data["w"], dtype=np.float64)
        self.schedule.k = int(data.get("k", 0))
