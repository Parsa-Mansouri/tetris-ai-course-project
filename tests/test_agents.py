"""Run each agent for 2 short episodes on the real env."""
import numpy as np
import pytest

from tetris_rl.agents import make_agent
from tetris_rl.env import make_env

BASE = {"gamma": 0.95, "alpha": 0.05, "episodes": 10, "piece_cap": 30,
        "epsilon": {"start": 1.0, "min": 0.01, "reach_frac": 0.65},
        "bins": {"holes": [1, 2, 3], "bumpiness": [3, 6, 10], "max_height": [5, 10, 15], "lines": [1, 2, 3, 4]}}
CFGS = {
    "approx_q": {},
    "tabular_q": {},
    "tabular_q_fn": {"method": "tabular_q", "exploration": "exploration_function"},
    "random": {},
    "heuristic": {},
}


def cfg_for(name):
    return {**BASE, "method": name, **CFGS[name]}


def run(agent, episodes=2):
    env = make_env(piece_cap=30)
    for ep in range(episodes):
        obs, info = env.reset(seed=ep + 1)
        done = False
        while not done:
            mask = info["action_mask"]
            a = agent.act(obs, mask, greedy=False)
            assert mask[a], "agent chose an illegal action"
            obs2, r, term, trunc, info2 = env.step(a)
            agent.update(obs, a, r, obs2, info2["action_mask"], term)
            obs, info, done = obs2, info2, term or trunc
        agent.end_episode()
    # greedy action also legal
    assert info["action_mask"][agent.act(obs, info["action_mask"], greedy=True)]
    env.close()


@pytest.mark.parametrize("name", list(CFGS))
def test_agent_runs_and_saves(name, tmp_path):
    agent = make_agent(cfg_for(name), 7)
    run(agent)
    p = tmp_path / "a.json"
    agent.save(p)
    other = make_agent(cfg_for(name), 8)
    other.load(p)
    if hasattr(agent, "w"):
        assert np.allclose(agent.w, other.w)
    if hasattr(agent, "Q"):
        assert np.allclose(agent.Q, other.Q) and np.allclose(agent.N, other.N)
    assert other.epsilon == pytest.approx(agent.epsilon)


def test_heuristic_picks_min_holes():
    agent = make_agent(cfg_for("heuristic"), 1)
    env = make_env(piece_cap=30)
    obs, info = env.reset(seed=3)
    for _ in range(10):
        mask = info["action_mask"]
        a = agent.act(obs, mask, greedy=True)
        legal = np.flatnonzero(mask & (obs[:, 5] < 0.5))
        assert obs[a, 2] == obs[legal, 2].min()
        obs, r, term, trunc, info = env.step(a)
        if term or trunc:
            break
    env.close()


def test_heuristic_tie_break_and_topout():
    agent = make_agent(cfg_for("heuristic"), 1)
    obs = np.zeros((40, 6))
    mask = np.zeros(40, bool)
    mask[[3, 5, 9]] = True
    obs[3] = [50, 5, 1, 0, 0, 0]
    obs[5] = [40, 5, 1, 0, 0, 0]   # same holes, lower height -> wins
    obs[9] = [10, 1, 0, 0, 0, 1]   # topout, ignored
    assert agent.act(obs, mask, True) == 5
    obs[3] = obs[5] = [0, 0, 0, 0, 0, 1]  # all topout (env zeroes features): lowest id
    assert agent.act(obs, mask, True) == 3
