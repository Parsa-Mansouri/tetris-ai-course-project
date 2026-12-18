"""Features, table keys, reward shaping and the epsilon schedule.

The env gives raw features f(s,a) for each of the 40 placements (afterstates).
  * Approximate Q-learning uses normalize(): 7 numbers in about [0, 1].
  * Tabular Q-learning uses bin_key(): the raw numbers are cut into bins and
    combined into ONE integer, the table index phi(f(s,a)).
  * Shaping adds F = gamma*Phi(s') - Phi(s) to the reward (potential-based).
"""
from __future__ import annotations

import numpy as np

# Raw column order from env.py: agg_height, max_height, holes, bumpiness, lines, topout
NORM = {"agg_height": 200, "max_height": 20, "holes": 50, "bumpiness": 100, "lines": 4}
_COL = {"agg_height": 0, "max_height": 1, "holes": 2, "bumpiness": 3, "lines": 4, "topout": 5}
# Bin features in a fixed order (this order defines the mixed-radix key).
_BIN_ORDER = ["holes", "bumpiness", "max_height", "lines"]


def normalize(obs: np.ndarray) -> np.ndarray:
    """(40, 6) raw -> (40, 7): 5 scaled features, topout flag, bias = 1."""
    obs = np.asarray(obs, dtype=np.float64)
    out = np.empty(obs.shape[:-1] + (7,))
    for i, name in enumerate(["agg_height", "max_height", "holes", "bumpiness", "lines"]):
        out[..., i] = obs[..., _COL[name]] / NORM[name]
    out[..., 5] = obs[..., 5]  # topout stays 0 or 1
    out[..., 6] = 1.0  # bias feature
    return out


def _sizes(bins: dict) -> list[int]:
    """Number of bins per feature = number of edges + 1."""
    return [len(bins[name]) + 1 for name in _BIN_ORDER]


def n_keys(bins: dict) -> int:
    """Table size: all bin combinations + 1 reserved key for topout."""
    return int(np.prod(_sizes(bins))) + 1


def bin_key(row: np.ndarray, bins: dict) -> int:
    """One raw feature row (6,) -> table index phi(f(s,a))."""
    if row[_COL["topout"]] > 0.5:
        return n_keys(bins) - 1  # reserved last key for game-over placements
    key = 0
    for name, size in zip(_BIN_ORDER, _sizes(bins)):
        b = int(np.digitize(row[_COL[name]], bins[name]))
        key = key * size + min(b, size - 1)  # mixed-radix digit
    return key


def potential(state_features: np.ndarray, c_holes: float, c_bump: float) -> float:
    """Phi(s) = -c_h * holes - c_b * bumpiness. state_features = [agg, max, holes, bump]."""
    return float(-c_holes * state_features[2] - c_bump * state_features[3])


def shaping(phi_s: float, phi_s2: float, gamma: float, terminal: bool) -> float:
    """F = gamma*Phi(s') - Phi(s), with Phi(terminal) = 0."""
    nxt = 0.0 if terminal else phi_s2
    return float(gamma * nxt - phi_s)


def decay_rate(eps_start: float, eps_min: float, reach_frac: float, episodes: int) -> float:
    """d such that eps_start * d^(reach_frac*episodes) = eps_min."""
    return float((eps_min / eps_start) ** (1.0 / (reach_frac * episodes)))


class EpsilonSchedule:
    """eps_k = max(eps_min, eps_0 * d^k); k = number of finished episodes."""

    def __init__(self, eps_start: float, eps_min: float, d: float):
        self.eps_start, self.eps_min, self.d, self.k = eps_start, eps_min, d, 0

    @property
    def value(self) -> float:
        return max(self.eps_min, self.eps_start * self.d ** self.k)

    def step(self) -> None:
        self.k += 1
