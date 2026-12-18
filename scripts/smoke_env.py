"""Smoke test: play random legal placements until game over and print what we see."""
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tetris_rl.env import FEATURE_NAMES, make_env, random_legal_action  # noqa: E402

env = make_env(piece_cap=500)
rng = np.random.default_rng(1)
obs, info = env.reset(seed=1)
print("obs shape", obs.shape, "features", FEATURE_NAMES)
print("legal actions", int(info["action_mask"].sum()), "of", info["action_mask"].size)
print("board shape", info["board"].shape)
t0 = time.time()
total, lines, done = 0.0, 0, False
while not done:
    a = random_legal_action(info["action_mask"], rng)
    pred = obs[a]
    obs, r, term, trunc, info = env.step(a)
    total += r
    lines += info["lines_cleared"]
    assert pred[4] == info["lines_cleared"] or term, (pred, info["lines_cleared"])
    print(f"piece {info['pieces']:3d} a={a:2d} r={r:6.1f} lines={info['lines_cleared']} "
          f"legal={int(info['action_mask'].sum())} topout_actions={int(obs[:, 5].sum())} term={term}")
    done = term or trunc
dt = time.time() - t0
print(f"return={total} lines={lines} pieces={info['pieces']} time/step={dt / info['pieces'] * 1000:.2f} ms")
print(info["board"])
