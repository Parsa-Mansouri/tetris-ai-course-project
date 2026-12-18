"""Greedy evaluation (no learning) and the baseline runner.

Usage:
  python -m tetris_rl.evaluate --config configs/random.yaml --seed 1 [--out results]
      -> results/<name>/seed<s>/{config.yaml, final_eval.csv, timing.json}   (baselines)
  python -m tetris_rl.evaluate --checkpoint results/A_main/seed1/ckpt_100.json \
      --config configs/A_main.yaml [--episodes 20]
      -> prints mean/std of lines and pieces over the eval games
"""
from __future__ import annotations

import argparse
import copy
import csv
import json
import platform
import random
import time
from pathlib import Path
from typing import Any

import numpy as np
import yaml

from tetris_rl.env import make_env


def cpu_name() -> str:
    """CPU model name (for timing.json). On Windows read it from the registry."""
    name = platform.processor() or platform.machine()
    try:
        import winreg  # only exists on Windows
        key = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0")
        name = winreg.QueryValueEx(key, "ProcessorNameString")[0].strip()
    except Exception:
        pass  # non-Windows: keep the platform fallback
    return name


def load_config(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def resolve_config(cfg: dict[str, Any], episodes: int | None = None) -> dict[str, Any]:
    """Copy the config, optionally override episodes, add the computed epsilon decay d.

    d = (eps_min / eps_0) ** (1 / (reach_frac * episodes)), see CONTRACTS section 3.
    It is stored in cfg["epsilon"]["decay"] (agents may use it or recompute it).
    """
    cfg = copy.deepcopy(cfg)
    if episodes is not None:
        cfg["episodes"] = int(episodes)
    eps = cfg["epsilon"]
    start, low = float(eps["start"]), float(eps["min"])
    steps = max(1.0, float(eps["reach_frac"]) * int(cfg["episodes"]))
    if start <= 0.0:
        eps["decay"] = 1.0  # epsilon is always 0 (exploration function)
    else:
        eps["decay"] = (max(low, 1e-12) / start) ** (1.0 / steps)
    return cfg


def run_games(agent, cfg: dict[str, Any], n_games: int, env=None) -> list[tuple[int, int, int]]:
    """Play n_games greedy games (agent does NOT learn).

    Game i uses env seed eval.seed_base + i + 1, the same for every run, so all
    methods are compared on the same piece sequences.
    Returns a list of (eval_seed, lines, pieces).
    """
    own_env = env is None
    if own_env:
        env = make_env(piece_cap=cfg["piece_cap"])
    base = int(cfg["eval"]["seed_base"])
    results = []
    for i in range(n_games):
        seed = base + i + 1
        obs, info = env.reset(seed=seed)
        lines, done = 0, False
        while not done:
            a = agent.act(obs, info["action_mask"], greedy=True)
            obs, _, terminated, truncated, info = env.step(a)
            lines += info["lines_cleared"]
            done = terminated or truncated
        results.append((seed, lines, info["pieces"]))
    if own_env:
        env.close()
    return results


def write_final_eval(path: Path, rows: list[tuple[int, int, int]]) -> None:
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["eval_seed", "lines", "pieces"])
        w.writerows(rows)


def main() -> None:
    p = argparse.ArgumentParser(description="Evaluate a baseline or a checkpoint (greedy, no learning).")
    p.add_argument("--config", required=True)
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--out", default="results")
    p.add_argument("--checkpoint", default=None, help="agent JSON file; if given, only print statistics")
    p.add_argument("--episodes", type=int, default=None, help="number of eval games (default: eval.episodes)")
    args = p.parse_args()

    from tetris_rl.agents import make_agent  # imported here so --help works without agents

    cfg = resolve_config(load_config(args.config))
    n_games = args.episodes or int(cfg["eval"]["episodes"])
    random.seed(args.seed)
    np.random.seed(args.seed)
    agent = make_agent(cfg, args.seed)

    if args.checkpoint:
        agent.load(args.checkpoint)
        rows = run_games(agent, cfg, n_games)
        lines = np.array([r[1] for r in rows], float)
        pieces = np.array([r[2] for r in rows], float)
        print(f"checkpoint: {args.checkpoint}  games: {n_games}")
        print(f"lines  mean {lines.mean():.2f}  std {lines.std():.2f}")
        print(f"pieces mean {pieces.mean():.2f}  std {pieces.std():.2f}")
        return

    # Baseline run: no training, just 20 evaluation games.
    if cfg["method"] not in ("random", "heuristic"):
        raise SystemExit("Without --checkpoint, evaluate.py only runs baselines (random, heuristic).")
    out_dir = Path(args.out) / cfg["name"] / f"seed{args.seed}"
    out_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    rows = run_games(agent, cfg, n_games)
    write_final_eval(out_dir / "final_eval.csv", rows)
    with open(out_dir / "config.yaml", "w") as f:
        yaml.safe_dump(cfg, f, sort_keys=False)
    with open(out_dir / "timing.json", "w") as f:
        json.dump({"train_seconds": 0.0, "eval_seconds": time.time() - t0, "cpu": cpu_name()}, f)
    print(f"{cfg['name']} seed{args.seed}: mean lines {np.mean([r[1] for r in rows]):.2f}, "
          f"mean pieces {np.mean([r[2] for r in rows]):.1f} -> {out_dir}")


if __name__ == "__main__":
    main()
