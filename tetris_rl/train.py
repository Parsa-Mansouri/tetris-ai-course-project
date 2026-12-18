"""Training loop for approximate Q-learning and tabular Q-learning.

Usage:
  python -m tetris_rl.train --config configs/A_main.yaml --seed 1 [--episodes N] [--out results]
  -> results/<cfg.name>/seed<s>/{config.yaml, train.csv, eval.csv, final_eval.csv, ckpt_*.json, timing.json}

RL idea: the agent plays many episodes. After EVERY step it updates itself
(online TD learning). epsilon-greedy exploration makes it try random moves
often at the start and rarely at the end.
"""
from __future__ import annotations

import argparse
import csv
import json
import random
import time
from pathlib import Path

import numpy as np
import yaml

from tetris_rl.env import make_env
from tetris_rl.evaluate import cpu_name, load_config, resolve_config, run_games, write_final_eval
from tetris_rl.features import potential, shaping


def train(cfg: dict, seed: int, out_root: str) -> Path:
    from tetris_rl.agents import make_agent

    out_dir = Path(out_root) / cfg["name"] / f"seed{seed}"
    out_dir.mkdir(parents=True, exist_ok=True)
    with open(out_dir / "config.yaml", "w") as f:
        yaml.safe_dump(cfg, f, sort_keys=False)

    # Seeding: global RNGs for safety; the agent has its own rng.
    random.seed(seed)
    np.random.seed(seed)
    agent = make_agent(cfg, seed)
    env = make_env(piece_cap=cfg["piece_cap"])

    n_ep = int(cfg["episodes"])
    gamma = float(cfg["gamma"])
    shaped = bool(cfg["reward"]["shaped"])
    c_h, c_b = float(cfg["reward"]["c_holes"]), float(cfg["reward"]["c_bump"])
    every = int(cfg["eval"]["every"])
    n_eval = int(cfg["eval"]["episodes"])

    # Checkpoint episodes: fraction f -> episode round(f * n_ep); file name uses percent.
    # A list of pairs (not a dict): two fractions may round to the same episode and both files must be written.
    ckpts: list[tuple[int, str]] = [
        (int(round(f * n_ep)), f"ckpt_{int(round(f * 100)):03d}.json") for f in cfg["checkpoints"]
    ]

    train_f = open(out_dir / "train.csv", "w", newline="")
    eval_f = open(out_dir / "eval.csv", "w", newline="")
    train_w, eval_w = csv.writer(train_f), csv.writer(eval_f)
    train_w.writerow(["episode", "return_shaped", "return_env", "lines", "pieces", "epsilon", "seconds"])
    eval_w.writerow(["episode", "eval_lines_mean", "eval_lines_std", "eval_pieces_mean"])

    def do_eval(ep_done: int) -> None:
        """Greedy games, no learning, on the fixed eval seeds."""
        rows = run_games(agent, cfg, n_eval, env=env)
        lines = np.array([r[1] for r in rows], float)
        pieces = np.array([r[2] for r in rows], float)
        eval_w.writerow([ep_done, f"{lines.mean():.4f}", f"{lines.std():.4f}", f"{pieces.mean():.4f}"])
        eval_f.flush()

    def do_ckpt(ep_done: int) -> None:
        for ep, name in ckpts:
            if ep == ep_done:
                agent.save(str(out_dir / name))

    train_clock = 0.0  # training seconds only (evaluation time is not counted)
    do_eval(0)
    do_ckpt(0)

    for k in range(n_ep):
        t0 = time.time()
        eps_used = float(agent.epsilon)  # value used during this episode
        obs, info = env.reset(seed=seed * 100000 + k + 1)
        ret_shaped = ret_env = 0.0
        lines = 0
        done = False
        while not done:
            mask = info["action_mask"]
            a = agent.act(obs, mask, greedy=False)
            phi_s = potential(info["state_features"], c_h, c_b) if shaped else 0.0
            next_obs, r, terminated, truncated, next_info = env.step(a)
            reward = r
            if shaped:
                # Potential-based shaping F = gamma*Phi(s') - Phi(s); Phi(terminal) = 0.
                phi_s2 = 0.0 if terminated else potential(next_info["state_features"], c_h, c_b)
                reward = r + shaping(phi_s, phi_s2, gamma, terminated)
            # Only a real game over is terminal. A truncated (piece cap) episode still bootstraps.
            agent.update(obs, a, reward, next_obs, next_info["action_mask"], terminal=terminated)
            ret_env += r
            ret_shaped += reward
            lines += next_info["lines_cleared"]
            obs, info = next_obs, next_info
            done = terminated or truncated
        agent.end_episode()
        train_clock += time.time() - t0
        train_w.writerow([k + 1, f"{ret_shaped:.4f}", f"{ret_env:.4f}", lines, info["pieces"],
                          f"{eps_used:.6f}", f"{train_clock:.2f}"])
        ep_done = k + 1
        if ep_done % 10 == 0:
            train_f.flush()
        if ep_done % every == 0 and ep_done != n_ep:
            do_eval(ep_done)
        do_ckpt(ep_done)

    do_eval(n_ep)  # final point of the learning curve
    train_f.close()
    eval_f.close()

    # Final evaluation: 20 greedy games of the final agent.
    write_final_eval(out_dir / "final_eval.csv", run_games(agent, cfg, 20, env=env))
    with open(out_dir / "timing.json", "w") as f:
        json.dump({"train_seconds": train_clock, "cpu": cpu_name()}, f)
    env.close()
    return out_dir


def main() -> None:
    p = argparse.ArgumentParser(description="Train one agent on one seed.")
    p.add_argument("--config", required=True)
    p.add_argument("--seed", type=int, required=True)
    p.add_argument("--episodes", type=int, default=None, help="override cfg episodes")
    p.add_argument("--eval-every", type=int, default=None, help="override cfg eval.every (used by run_all.py)")
    p.add_argument("--out", default="results")
    args = p.parse_args()
    cfg = load_config(args.config)
    if args.eval_every is not None:
        cfg["eval"]["every"] = args.eval_every
    cfg = resolve_config(cfg, args.episodes)
    if cfg["method"] in ("random", "heuristic"):
        raise SystemExit("Baselines have no training. Use: python -m tetris_rl.evaluate --config ...")
    out = train(cfg, args.seed, args.out)
    print(f"done: {out}")


if __name__ == "__main__":
    main()
