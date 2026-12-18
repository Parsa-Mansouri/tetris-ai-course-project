"""Test make_report_assets.py on FAKE runs generated in a temp folder (never in results/)."""
import csv
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "make_report_assets.py"


def write_csv(path: Path, header: list[str], rows: list[list]) -> None:
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


def fake_run(res: Path, name: str, cfg: dict, seeds: list[int], episodes: int = 60, train: bool = True) -> None:
    for s in seeds:
        d = res / name / f"seed{s}"
        d.mkdir(parents=True)
        rng = np.random.default_rng(s + sum(map(ord, name)))  # per-run offset: run mix-ups are caught
        cfg = dict(cfg, name=name)
        (d / "config.yaml").write_text(yaml.safe_dump(cfg))
        (d / "timing.json").write_text(json.dumps({"train_seconds": 120.0, "cpu": "FakeCPU"}))
        write_csv(d / "final_eval.csv", ["eval_seed", "lines", "pieces"],
                  [[i, int(rng.integers(5, 15)), int(rng.integers(100, 200))] for i in range(20)])
        if train:
            d_ = (0.01) ** (1 / (0.65 * episodes))
            write_csv(d / "train.csv", ["episode", "return_shaped", "return_env", "lines", "pieces", "epsilon", "seconds"],
                      [[k, 0, 0, k / 6 + rng.random(), 100, max(0.01, d_ ** k), 0.1] for k in range(episodes)])
            write_csv(d / "eval.csv", ["episode", "eval_lines_mean", "eval_lines_std", "eval_pieces_mean"],
                      [[e, e / 6, 1, 100] for e in range(0, episodes + 1, 20)])


def test_report_assets(tmp_path: Path) -> None:
    res, media, web = tmp_path / "results", tmp_path / "media", tmp_path / "web"
    base = {"method": "approx_q", "episodes": 60, "piece_cap": 500, "gamma": 0.95, "alpha": 0.01,
            "epsilon": {"start": 1.0, "min": 0.01, "reach_frac": 0.65, "decay": 0.8376},
            "reward": {"shaped": True, "c_holes": 0.1, "c_bump": 0.02}}
    for k in ["A_main", "B_main", "A_fast_decay", "A_default_reward"]:
        fake_run(res, k, base, [1, 2, 3])
    fake_run(res, "random", {"method": "random"}, [1, 2, 3], train=False)
    fake_run(res, "A_sweep_a0.01_g0.9", base, [101, 102])
    fake_run(res, "A_sweep_a0.03", base, [101, 102])
    (res / "A_main" / "seed4").mkdir()  # unfinished seed: must be skipped with a warning
    readme = tmp_path / "README.md"
    readme.write_text("# T\n<!-- RESULTS_TABLE_START -->\nold\n<!-- RESULTS_TABLE_END -->\nend\n")
    findings = tmp_path / "findings.yaml"
    findings.write_text("reward_shaping: 'Shaping gives {A_main.final_lines_mean:.1f} lines.'\n"
                        "sweep_A: 'Dotted {A_sweep_a0.03.final_lines_mean:.2f} and {A_sweep_a0_01_g0_9.final_lines_mean:.2f}.'\n")

    cmd = [sys.executable, str(SCRIPT), "--results", str(res), "--media", str(media), "--web", str(web),
           "--readme", str(readme), "--findings", str(findings)]
    p = subprocess.run(cmd, capture_output=True, text=True, cwd=tmp_path)
    assert p.returncode == 0, p.stderr
    assert "cannot be formatted" not in p.stderr
    assert "unfinished" in p.stderr  # warning for seed4 / missing experiments

    s = json.loads((res / "summary.json").read_text())
    assert s["n_seeds"] == 3 and s["eval_episodes"] == 20 and s["ma_window"] == 20
    keys = [m["key"] for m in s["methods"]]
    assert keys == ["A_main", "B_main", "random"]
    assert s["methods"][2]["kind"] == "baseline"
    assert "sweep_A" in s["experiments"] and "reward_shaping" in s["experiments"]
    # recompute A_main mean independently
    per_seed = [np.mean(np.loadtxt(res / "A_main" / f"seed{i}" / "final_eval.csv", delimiter=",", skiprows=1)[:, 1])
                for i in (1, 2, 3)]
    assert abs(s["methods"][0]["final_lines_mean"] - np.mean(per_seed)) < 1e-4
    assert abs(s["methods"][0]["final_lines_std"] - np.std(per_seed)) < 1e-4
    assert (web / "summary.json").exists()
    assert s["setup"]["decay_d_A"] == 0.8376
    assert s["methods"][2]["episodes"] is None and s["methods"][0]["episodes"] == 60
    assert "�" not in p.stdout and "±" in p.stdout
    # different runs must give different numbers (generator has a per-run offset)
    assert s["methods"][0]["final_lines_mean"] != s["methods"][1]["final_lines_mean"]

    c = json.loads((web / "curves.json").read_text())
    assert len(c["series"]) == 2 and len(c["baselines"]) == 1
    assert len(c["series"][0]["episodes"]) <= 300
    e = json.loads((web / "experiments.json").read_text())["experiments"]
    by = {x["key"]: x for x in e}
    assert by["reward_shaping"]["finding"].startswith("Shaping gives ")
    assert by["eps_decay"]["finding"] is None
    sw_means = {r["key"]: r["final_lines_mean"] for r in s["experiments"]["sweep_A"]["runs"]}
    assert by["sweep_A"]["finding"] == (f"Dotted {sw_means['A_sweep_a0.03']:.2f} and "
                                        f"{sw_means['A_sweep_a0.01_g0.9']:.2f}.")
    assert "sweep_A" in by and "bins" not in by  # bins runs absent -> skipped
    assert len(json.loads((web / "epsilon.json").read_text())["series"]) == 2
    for n in ["curves_main", "exp_reward_shaping", "exp_eps_decay", "exp_sweep_A", "epsilon"]:
        assert (media / f"{n}.png").exists() and (media / f"{n}.svg").exists()
    table = (res / "results_table.md").read_text(encoding="utf-8")
    assert "| Method | Final lines (mean ± std)" in table and "3 seeds x 20 greedy eval games" in table
    r = readme.read_text(encoding="utf-8")
    p2 = subprocess.run(cmd, capture_output=True, text=True, cwd=tmp_path)  # idempotency
    assert p2.returncode == 0 and readme.read_text(encoding="utf-8") == r
    assert "\nold\n" not in r and "Approximate Q-learning" in r and r.startswith("# T") and r.rstrip().endswith("end")


def test_empty_results_and_readme_without_markers(tmp_path: Path) -> None:
    cmd = [sys.executable, str(SCRIPT), "--results", str(tmp_path / "none"), "--media", str(tmp_path / "m"),
           "--web", str(tmp_path / "w"), "--readme", str(tmp_path / "R.md")]
    assert subprocess.run(cmd, capture_output=True, text=True, cwd=tmp_path).returncode == 0
