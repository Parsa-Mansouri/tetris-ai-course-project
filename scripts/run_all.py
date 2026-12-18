"""Run every job in configs/runs.yaml in parallel. Finished jobs are skipped.

Usage:
  python scripts/run_all.py [--workers 12] [--only A_main,B_main] [--episodes-scale 0.1] [--out results]

A job = (run name, config, seed). A job is finished when final_eval.csv exists.
Each job runs in its own subprocess: python -m tetris_rl.train (or .evaluate for baselines).
The log of a job is results/<name>/seed<s>/log.txt.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent


def build_jobs(only: set[str] | None, scale: float, out: Path) -> list[dict]:
    runs = yaml.safe_load(open(ROOT / "configs" / "runs.yaml", encoding="utf-8"))
    jobs = []
    for run in runs:
        if only and run["name"] not in only:
            continue
        cfg_path = ROOT / run["config"]
        cfg = yaml.safe_load(open(cfg_path, encoding="utf-8"))
        for seed in run["seeds"]:
            jobs.append({
                "name": run["name"], "seed": seed, "config": str(cfg_path), "method": cfg["method"],
                "episodes": max(1, round(cfg["episodes"] * scale)),
                "eval_every": max(1, round(cfg["eval"]["every"] * scale)),
                "dir": out / run["name"] / f"seed{seed}",
                "out": str(out),
            })
    return jobs


def run_job(job: dict) -> tuple[str, int, float, int]:
    """Run one job in a subprocess. Returns (name, seed, seconds, return code)."""
    t0 = time.time()
    py = sys.executable
    if job["method"] in ("random", "heuristic"):
        cmd = [py, "-m", "tetris_rl.evaluate", "--config", job["config"], "--seed", str(job["seed"]),
               "--out", job["out"]]
    else:
        cmd = [py, "-m", "tetris_rl.train", "--config", job["config"], "--seed", str(job["seed"]),
               "--episodes", str(job["episodes"]), "--eval-every", str(job["eval_every"]),
               "--out", job["out"]]
    job["dir"].mkdir(parents=True, exist_ok=True)
    with open(job["dir"] / "log.txt", "w") as log:
        log.write("$ " + " ".join(cmd) + "\n")
        log.flush()
        code = subprocess.run(cmd, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT).returncode
    return job["name"], job["seed"], time.time() - t0, code


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=12)
    p.add_argument("--only", default=None, help="comma-separated run names")
    p.add_argument("--episodes-scale", type=float, default=1.0, help="multiply episodes and eval.every (smoke tests)")
    p.add_argument("--out", default="results")
    args = p.parse_args()

    out = Path(args.out)
    if not out.is_absolute():
        out = ROOT / out
    only = set(args.only.split(",")) if args.only else None
    jobs = build_jobs(only, args.episodes_scale, out)
    todo = [j for j in jobs if not (j["dir"] / "final_eval.csv").exists()]
    # Long jobs first, so the pool does not wait for one slow job at the end.
    todo.sort(key=lambda j: j["method"] in ("random", "heuristic"))
    print(f"{len(jobs)} jobs, {len(jobs) - len(todo)} already finished, {len(todo)} to run, "
          f"{args.workers} workers", flush=True)
    if not todo:
        return

    t0, done, failed = time.time(), 0, []
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(run_job, j) for j in todo]
        for fut in as_completed(futures):
            name, seed, secs, code = fut.result()
            done += 1
            elapsed = time.time() - t0
            eta = elapsed / done * (len(todo) - done)
            status = "ok" if code == 0 else f"FAILED (code {code}, see log.txt)"
            if code != 0:
                failed.append((name, seed))
            print(f"[{done}/{len(todo)}] {name} seed{seed} {status} in {secs:.0f}s | "
                  f"elapsed {elapsed / 60:.1f} min, ETA {eta / 60:.1f} min", flush=True)
    if failed:
        print("Failed jobs:", failed)
        sys.exit(1)
    print("All jobs finished.")


if __name__ == "__main__":
    main()
