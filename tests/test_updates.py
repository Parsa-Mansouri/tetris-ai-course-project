"""Hand-worked numbers (same example as docs/EXPLAIN.md)."""
import numpy as np
import pytest

from tetris_rl.agents import make_agent
from tetris_rl.features import (EpsilonSchedule, bin_key, decay_rate, n_keys,
                                normalize, potential, shaping)

BINS = {"holes": [1, 2, 3], "bumpiness": [3, 6, 10], "max_height": [5, 10, 15], "lines": [1, 2, 3, 4]}
W = [-0.5, -1.0, -2.0, -0.5, 2.0, -3.0, 1.0]


def raw(f):
    """Normalised f (first 5 numbers) -> raw env row (6,)."""
    return [f[0] * 200, f[1] * 20, f[2] * 50, f[3] * 100, f[4] * 4, f[5]]


def make_obs(rows):
    obs = np.zeros((40, 6))
    for i, r in enumerate(rows):
        obs[i] = r
    return obs


def approx():
    cfg = {"method": "approx_q", "gamma": 0.95, "alpha": 0.01, "episodes": 300,
           "epsilon": {"start": 1.0, "min": 0.01, "reach_frac": 0.65}}
    a = make_agent(cfg, 1)
    a.w = np.array(W)
    return a


def example():
    obs = make_obs([raw([0.30, 0.25, 0.04, 0.10, 0.25, 0])])  # action 0 = (s,a)
    nxt = make_obs([raw([0.32, 0.25, 0.04, 0.12, 0, 0]),   # a1
                    raw([0.28, 0.20, 0.06, 0.08, 0, 0]),   # a2
                    raw([0, 0, 0, 0, 1, 0])])              # a3 (illegal, Q=3.0)
    mask = np.zeros(40, bool)
    mask[:2] = True
    return obs, nxt, mask


def test_q_values():
    a = approx()
    obs, nxt, _ = example()
    assert a.q_values(obs)[0] == pytest.approx(0.97)
    q = a.q_values(nxt)
    assert q[0] == pytest.approx(0.45) and q[1] == pytest.approx(0.50) and q[2] == pytest.approx(3.0)


def test_approx_update_ignores_illegal_action():
    a = approx()
    obs, nxt, mask = example()
    diff = a.update(obs, 0, 1.0, nxt, mask, False)
    assert diff == pytest.approx(0.505)  # target 1.475 - 0.97
    f = np.array([0.30, 0.25, 0.04, 0.10, 0.25, 0, 1])
    assert np.allclose(a.w, np.array(W) + 0.01 * 0.505 * f)
    assert a.w[6] == pytest.approx(1.00505)
    assert a.w[4] == pytest.approx(2.0012625)


def test_approx_terminal_target_is_reward():
    a = approx()
    obs, nxt, mask = example()
    diff = a.update(obs, 0, 1.0, nxt, mask, True)
    assert diff == pytest.approx(1.0 - 0.97)


def tab_agent(**extra):
    cfg = {"method": "tabular_q", "gamma": 0.95, "alpha": 0.1, "episodes": 300, "bins": BINS,
           "epsilon": {"start": 1.0, "min": 0.01, "reach_frac": 0.65}, **extra}
    return make_agent(cfg, 1)


def tab_example(a):
    s = make_obs([[0, 0, 0, 0, 1, 0]])                      # key of (s,a)
    nxt = make_obs([[0, 0, 1, 0, 0, 0], [0, 0, 2, 0, 0, 0], [0, 0, 3, 0, 0, 0]])
    mask = np.zeros(40, bool)
    mask[:2] = True
    k = bin_key(s[0], BINS)
    k1, k2, k3 = (bin_key(r, BINS) for r in nxt[:3])
    assert len({k, k1, k2, k3}) == 4
    a.Q[k], a.Q[k1], a.Q[k2], a.Q[k3] = 2.0, 3.0, 5.0, 99.0  # k3 is illegal
    return s, nxt, mask, k


def test_tabular_update():
    a = tab_agent()
    s, nxt, mask, k = tab_example(a)
    a.update(s, 0, 11.0, nxt, mask, False)  # sample = 11 + 0.95*5 = 15.75
    assert a.Q[k] == pytest.approx(3.375)
    assert a.N[k] == 1


def test_tabular_terminal():
    a = tab_agent()
    s, nxt, mask, k = tab_example(a)
    a.update(s, 0, 0.0, nxt, mask, True)
    assert a.Q[k] == pytest.approx(1.8)


def test_exploration_function_target():
    a = tab_agent(exploration="exploration_function", explore_k=1.0)
    s, nxt, mask, k = tab_example(a)
    assert a.epsilon == 0.0
    a.N[bin_key(nxt[0], BINS)] = 1  # f = 3 + 1/2 = 3.5
    # key 2 unseen: f = 5 + 1/1 = 6 -> sample = 11 + 0.95*6 = 16.7
    a.update(s, 0, 11.0, nxt, mask, False)
    assert a.Q[k] == pytest.approx(0.9 * 2.0 + 0.1 * 16.7)


def test_bin_keys():
    assert n_keys(BINS) == 4 * 4 * 4 * 5 + 1
    assert bin_key(np.array([10, 3, 1, 5, 0, 1.0]), BINS) == n_keys(BINS) - 1  # topout
    keys = {bin_key(np.array([0, h, ho, b, l, 0.0]), BINS)
            for h in (0, 6, 12, 18) for ho in (0, 1, 2, 3) for b in (0, 3, 6, 10) for l in range(5)}
    assert len(keys) == 4 * 4 * 4 * 5 and max(keys) < n_keys(BINS) - 1


def test_normalize():
    n = normalize(np.array([[200, 20, 50, 100, 4, 1.0]]))
    assert np.allclose(n[0], [1, 1, 1, 1, 1, 1, 1])


def test_shaping_values():
    phi_s = potential(np.array([0, 0, 4, 10.0]), 0.1, 0.02)
    phi_s2 = potential(np.array([0, 0, 5, 8.0]), 0.1, 0.02)
    assert phi_s == pytest.approx(-0.6) and phi_s2 == pytest.approx(-0.66)
    assert shaping(phi_s, phi_s2, 0.95, False) == pytest.approx(-0.027)
    assert shaping(phi_s, phi_s2, 0.95, True) == pytest.approx(0.6)


def test_epsilon_decay():
    d = decay_rate(1.0, 0.01, 0.65, 300)
    assert d == pytest.approx(0.01 ** (1 / 195))
    sch = EpsilonSchedule(1.0, 0.01, d)
    for _ in range(195):
        sch.step()
    assert sch.value == pytest.approx(0.01)
    for _ in range(50):
        sch.step()
    assert sch.value == pytest.approx(0.01)  # stays at eps_min
    a = approx()
    assert a.epsilon == 1.0
    for _ in range(195):
        a.end_episode()
    assert a.epsilon == pytest.approx(0.01)
