"""Build all report assets (plots, tables, website JSON) from results/ only.

Usage:
  python scripts/make_report_assets.py [--results results] [--media media]
         [--web website/public/data] [--readme README.md] [--findings docs/findings.yaml]

docs/findings.yaml: {exp_key: "text"}. In the text use placeholders {RUN.METRIC:FORMAT}, e.g.
  {A_main.final_lines_mean:.1f}. RUN is a run folder name. Dots in run names are allowed
  ({A_sweep_a0.03.final_lines_mean:.2f}); the metric is the part after the LAST dot.
  The sanitized name also works (dots -> underscores: {A_sweep_a0_03.final_lines_mean:.2f}).

Nothing is invented here: every number comes from files written by the training code.
Missing runs or experiments are skipped with a warning, so it works on partial results.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import yaml
import matplotlib

matplotlib.use("Agg")  # no window needed
import matplotlib.pyplot as plt  # noqa: E402

# ---------------------------------------------------------------- constants
MA_WINDOW = 20            # trailing moving-average window for learning curves
MAX_POINTS = 300          # website series are downsampled to at most this many points
THRESHOLD_FRACTION = 0.5  # episodes_to_threshold: eval mean >= 50% of the seed's final mean
STD_DDOF = 0              # np.std ddof=0 (population std) is used for every "std over seeds"
THRESHOLD_RULE = "first evaluation whose mean lines >= 50% of that seed's final mean lines"
TABLE_START, TABLE_END = "<!-- RESULTS_TABLE_START -->", "<!-- RESULTS_TABLE_END -->"
PLACEHOLDER = "TBD (filled by scripts/make_report_assets.py)"

LABELS = {
    "A_main": "Approximate Q-learning (linear)",
    "B_main": "Tabular Q-learning (afterstate bins)",
    "random": "Random agent",
    "heuristic": "Heuristic (fewest holes)",
    "A_default_reward": "Linear Q, default reward (no shaping)",
    "A_fast_decay": "Linear Q, fast epsilon decay (0.2)",
    "B_coarse_bins": "Tabular Q, coarse bins",
    "B_fine_bins": "Tabular Q, fine bins",
    "B_explore_fn": "Tabular Q, exploration function",
}
# Piece palette from the contract (plots, video, website)
COLORS = {
    "A_main": "#4C7BF2", "B_main": "#F2994A", "random": "#8A8F98", "heuristic": "#4CC38A",
    "A_default_reward": "#F2555A", "A_fast_decay": "#A66CFF",
    "B_coarse_bins": "#F2C94C", "B_fine_bins": "#3FC1D9", "B_explore_fn": "#F2555A",
}
FALLBACK_COLORS = ["#4C7BF2", "#F2994A", "#4CC38A", "#A66CFF", "#F2555A", "#3FC1D9", "#F2C94C"]
BASELINES = ["random", "heuristic"]
MAIN_METHODS = ["A_main", "B_main"]

# key -> (title, factor, run keys). sweep_A runs are discovered by name (A_sweep_*).
EXPERIMENTS: dict[str, tuple[str, str, list[str]]] = {
    "reward_shaping": ("Reward shaping", "reward.shaped", ["A_main", "A_default_reward"]),
    "eps_decay": ("Epsilon decay speed", "epsilon.reach_frac (0.65 vs 0.2)", ["A_main", "A_fast_decay"]),
    "bins": ("Bin resolution (tabular)", "bins.max_height edges", ["B_main", "B_coarse_bins", "B_fine_bins"]),
    "explore_fn": ("Exploration function (tabular)", "epsilon-greedy vs f(u,n)=u+k/n", ["B_main", "B_explore_fn"]),
}


def label(key: str) -> str:
    return LABELS.get(key, key)


def color(key: str, i: int = 0) -> str:
    return COLORS.get(key, FALLBACK_COLORS[i % len(FALLBACK_COLORS)])


def warn(msg: str) -> None:
    print(f"WARNING: {msg}", file=sys.stderr)


# ---------------------------------------------------------------- reading results
def read_csv(path: Path) -> dict[str, np.ndarray]:
    """Read a numeric CSV into {column: array}."""
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        return {}
    return {k: np.array([float(r[k]) for r in rows]) for k in rows[0]}


def moving_average(x: np.ndarray, window: int = MA_WINDOW) -> np.ndarray:
    """Trailing moving average (uses fewer points at the start)."""
    c = np.cumsum(np.insert(x.astype(float), 0, 0.0))
    out = np.empty(len(x))
    for i in range(len(x)):
        lo = max(0, i + 1 - window)
        out[i] = (c[i + 1] - c[lo]) / (i + 1 - lo)
    return out


def load_seed(sdir: Path) -> dict[str, Any] | None:
    """Load one seed folder. Returns None if there is no final_eval.csv yet."""
    fe = sdir / "final_eval.csv"
    if not fe.exists():
        warn(f"{sdir} has no final_eval.csv (unfinished run), skipped")
        return None
    final = read_csv(fe)
    if not final or len(final.get("lines", [])) == 0:
        warn(f"{fe} is empty, skipped")
        return None
    d: dict[str, Any] = {
        "seed": int(sdir.name.replace("seed", "")),
        "final_lines": float(np.mean(final["lines"])),
        "final_pieces": float(np.mean(final["pieces"])),
        "n_eval_games": len(final["lines"]),
        "train_minutes": None, "ett": None, "curve": None, "epsilon": None, "cpu": None,
    }
    if (sdir / "timing.json").exists():
        t = json.loads((sdir / "timing.json").read_text())
        d["train_minutes"] = float(t.get("train_seconds", 0.0)) / 60.0
        d["cpu"] = t.get("cpu")
    if (sdir / "config.yaml").exists():
        d["config"] = yaml.safe_load((sdir / "config.yaml").read_text())
    if (sdir / "eval.csv").exists():
        ev = read_csv(sdir / "eval.csv")
        if ev and d["final_lines"] > 0:
            hit = np.where(ev["eval_lines_mean"] >= THRESHOLD_FRACTION * d["final_lines"])[0]
            d["ett"] = float(ev["episode"][hit[0]]) if len(hit) else None
    if (sdir / "train.csv").exists():
        tr = read_csv(sdir / "train.csv")
        if tr:
            d["curve"] = moving_average(tr["lines"])
            d["epsilon"] = tr["epsilon"]
    return d


def load_run(results: Path, name: str) -> dict[str, Any] | None:
    """Aggregate all finished seeds of one run name."""
    rdir = results / name
    if not rdir.is_dir():
        return None
    seeds = [s for s in (load_seed(p) for p in sorted(rdir.glob("seed*"), key=lambda p: int(p.name[4:])
                                                      if p.name[4:].isdigit() else 0)) if s]
    if not seeds:
        warn(f"run {name}: no finished seeds, skipped")
        return None
    cfg = seeds[0].get("config", {})
    return {"key": name, "seeds": seeds, "config": cfg}


def mean_std(vals: list[float]) -> tuple[float | None, float | None]:
    v = [x for x in vals if x is not None]
    if not v:
        return None, None
    return float(np.mean(v)), float(np.std(v, ddof=STD_DDOF))


def round_floats(o: Any, nd: int = 4) -> Any:
    """Round every float inside nested dict/list (keeps the website free of 0.0999999 values)."""
    if isinstance(o, float):
        return round(o, nd)
    if isinstance(o, dict):
        return {k: round_floats(v, nd) for k, v in o.items()}
    if isinstance(o, list):
        return [round_floats(v, nd) for v in o]
    return o


def run_metrics(run: dict[str, Any]) -> dict[str, Any]:
    """Per-run numbers: mean +- std OVER SEEDS of the per-seed means."""
    s = run["seeds"]
    lm, ls = mean_std([x["final_lines"] for x in s])
    pm, ps = mean_std([x["final_pieces"] for x in s])
    em, es = mean_std([x["ett"] for x in s])
    tm, _ = mean_std([x["train_minutes"] for x in s])
    cfg = run["config"]
    is_base = cfg.get("method") in ("random", "heuristic") or run["key"] in BASELINES
    return {"key": run["key"], "label": label(run["key"]), "kind": "baseline" if is_base else "method",
            "final_lines_mean": lm, "final_lines_std": ls, "final_pieces_mean": pm, "final_pieces_std": ps,
            "episodes_to_threshold_mean": em, "episodes_to_threshold_std": es,
            "train_minutes_mean": tm, "episodes": None if is_base else cfg.get("episodes"), "n_seeds": len(s)}


def curve_stats(run: dict[str, Any]) -> dict[str, np.ndarray] | None:
    """Mean and std over seeds of the moving-average training curve (episode i = i+1)."""
    curves = [s["curve"] for s in run["seeds"] if s["curve"] is not None]
    if not curves:
        return None
    n = min(len(c) for c in curves)  # cut to the shortest seed
    m = np.stack([c[:n] for c in curves])
    return {"episodes": np.arange(1, n + 1), "mean": m.mean(0), "std": m.std(0, ddof=STD_DDOF)}


def downsample_idx(n: int, max_points: int = MAX_POINTS) -> np.ndarray:
    if n <= max_points:
        return np.arange(n)
    return np.unique(np.linspace(0, n - 1, max_points).round().astype(int))


def r4(a: np.ndarray) -> list[float]:
    return [round(float(x), 4) for x in a]


def series_json(key: str, cs: dict[str, np.ndarray]) -> dict[str, Any]:
    i = downsample_idx(len(cs["episodes"]))
    return {"key": key, "label": label(key), "episodes": [int(x) for x in cs["episodes"][i]],
            "mean": r4(cs["mean"][i]), "std": r4(cs["std"][i])}


# ---------------------------------------------------------------- plotting
def style() -> None:
    plt.rcParams.update({"axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
                         "grid.alpha": 0.25, "font.size": 10, "axes.titlesize": 10.5,
                         "legend.frameon": False})


def save_fig(fig: plt.Figure, media: Path, name: str) -> None:
    media.mkdir(parents=True, exist_ok=True)
    fig.savefig(media / f"{name}.png", dpi=160, bbox_inches="tight")
    fig.savefig(media / f"{name}.svg", bbox_inches="tight")
    plt.close(fig)
    print(f"  wrote {media / (name + '.png')} and .svg")


def plot_curves(media: Path, name: str, title: str, runs: list[dict], baselines: list[dict]) -> None:
    fig, ax = plt.subplots(figsize=(7, 4.2))
    n_seeds = 0
    for i, run in enumerate(runs):
        cs = curve_stats(run)
        if cs is None:
            continue
        n_seeds = max(n_seeds, len(run["seeds"]))
        c = color(run["key"], i)
        ax.plot(cs["episodes"], cs["mean"], color=c, lw=1.8, label=label(run["key"]))
        ax.fill_between(cs["episodes"], cs["mean"] - cs["std"], cs["mean"] + cs["std"], color=c, alpha=0.2, lw=0)
    for b in baselines:
        m = run_metrics(b)
        c = color(b["key"])
        ax.axhline(m["final_lines_mean"], color=c, ls="--", lw=1.3, label=f"{label(b['key'])} (final eval)")
        ax.axhspan(m["final_lines_mean"] - m["final_lines_std"], m["final_lines_mean"] + m["final_lines_std"],
                   color=c, alpha=0.12, lw=0)
    ax.set_xlabel("Training episode")
    ax.set_ylabel("Lines cleared per episode")
    ax.set_title(f"{title}\nmoving average (window {MA_WINDOW}), mean ± 1 std over {n_seeds} seeds")
    ax.legend(loc="best", fontsize=8.5)
    save_fig(fig, media, name)


def plot_sweep(media: Path, runs: list[dict]) -> None:
    ms = sorted((run_metrics(r) for r in runs), key=lambda m: m["key"])
    fig, ax = plt.subplots(figsize=(max(5.5, 0.9 * len(ms) + 2), 4.2))
    x = np.arange(len(ms))
    ax.bar(x, [m["final_lines_mean"] for m in ms], yerr=[m["final_lines_std"] for m in ms],
           color=[FALLBACK_COLORS[i % 7] for i in range(len(ms))], capsize=3)
    ax.set_xticks(x)
    ax.set_xticklabels([m["key"].replace("A_sweep_", "") for m in ms], rotation=30, ha="right")
    ax.set_xlabel("Sweep configuration (alpha, gamma)")
    ax.set_ylabel("Final lines (greedy eval)")
    nseeds = max(m["n_seeds"] for m in ms)
    ax.set_title(f"Hyper-parameter sweep (linear Q)\nfinal lines, mean ± std over {nseeds} sweep seeds")
    save_fig(fig, media, "exp_sweep_A")


def plot_epsilon(media: Path, eps: list[tuple[str, np.ndarray]]) -> None:
    fig, ax = plt.subplots(figsize=(7, 3.8))
    for i, (key, e) in enumerate(eps):
        ax.plot(np.arange(1, len(e) + 1), e, color=color(key, i), lw=1.8, label=label(key))
    ax.set_xlabel("Training episode")
    ax.set_ylabel("Epsilon")
    ax.set_title("Epsilon schedule: epsilon_k = max(eps_min, eps_0 * d^k)")
    ax.legend()
    save_fig(fig, media, "epsilon")


# ---------------------------------------------------------------- findings / table / readme
def fmt(v: Any, spec: str = ".1f") -> str:
    return "n/a" if v is None else format(v, spec)


def load_findings(path: Path, metrics: dict[str, dict]) -> dict[str, str | None]:
    """docs/findings.yaml: {exp_key: "text with {A_main.final_lines_mean:.1f}"}."""
    if not path.exists():
        return {}
    raw = yaml.safe_load(path.read_text()) or {}
    # Register each run under its real name and under a sanitized name ('.' -> '_').
    table: dict[str, dict] = {}
    for k, m in metrics.items():
        table[k] = m
        table[k.replace(".", "_")] = m
    # {RUN.METRIC:FORMAT}; RUN may contain dots, METRIC is after the last dot.
    pat = re.compile(r"\{([\w.]+)\.(\w+)(?::([^{}]*))?\}")

    def sub(mt: re.Match) -> str:
        run, metric, spec = mt.group(1), mt.group(2), mt.group(3) or ""
        return format(table[run][metric], spec)  # errors are handled by the caller

    out: dict[str, str | None] = {}
    for k, text in raw.items():
        try:
            out[k] = pat.sub(sub, str(text))
        except (KeyError, ValueError, TypeError) as e:
            warn(f"finding '{k}' cannot be formatted ({e!r}); using null")
            out[k] = None
    return out


def results_table(methods: list[dict], n_seeds: int, n_eval: int) -> str:
    lines = ["| Method | Final lines (mean ± std) | Pieces placed (mean ± std) | Episodes to threshold | Train time (min) |",
             "|---|---|---|---|---|"]
    for m in methods:
        ett = "-" if m["kind"] == "baseline" or m["episodes_to_threshold_mean"] is None else \
            f"{m['episodes_to_threshold_mean']:.0f} ± {m['episodes_to_threshold_std']:.0f}"
        tm = "-" if m["kind"] == "baseline" or m["train_minutes_mean"] is None else f"{m['train_minutes_mean']:.1f}"
        lines.append(f"| {m['label']} | {m['final_lines_mean']:.1f} ± {m['final_lines_std']:.1f} | "
                     f"{m['final_pieces_mean']:.1f} ± {m['final_pieces_std']:.1f} | {ett} | {tm} |")
    lines.append("")
    lines.append(f"*Mean ± std over {n_seeds} seeds (std over the per-seed means, ddof=0), each seed scored on "
                 f"{n_eval} greedy evaluation games. {n_seeds} seeds x {n_eval} greedy eval games. "
                 f"Threshold: {THRESHOLD_RULE}.*")
    return "\n".join(lines) + "\n"


def update_readme(readme: Path, table: str) -> None:
    if not readme.exists():
        warn(f"{readme} not found, README not updated")
        return
    text = readme.read_text(encoding="utf-8")
    a, b = text.find(TABLE_START), text.find(TABLE_END)
    if a < 0 or b < a:
        warn("README has no RESULTS_TABLE markers, left untouched")
        return
    new = text[:a + len(TABLE_START)] + "\n" + table + text[b:]
    readme.write_text(new, encoding="utf-8")
    print(f"  updated results table in {readme}")


def write_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(round_floats(obj), indent=1), encoding="utf-8")
    print(f"  wrote {path}")


# ---------------------------------------------------------------- main
def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):  # Windows console is cp1252 by default
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--results", default="results")
    ap.add_argument("--media", default="media")
    ap.add_argument("--web", default="website/public/data")
    ap.add_argument("--readme", default="README.md")
    ap.add_argument("--findings", default="docs/findings.yaml")
    a = ap.parse_args()
    results, media, web = Path(a.results), Path(a.media), Path(a.web)
    style()
    print(f"Std convention: np.std(ddof={STD_DDOF}) over seeds; MA window {MA_WINDOW}; threshold: {THRESHOLD_RULE}")

    # discover all runs
    names = [p.name for p in sorted(results.iterdir()) if p.is_dir()] if results.is_dir() else []
    runs: dict[str, dict] = {}
    for n in names:
        r = load_run(results, n)
        if r:
            runs[n] = r
    if not runs:
        warn(f"no finished runs found in {results}; nothing to do")
        return 0
    metrics = {k: run_metrics(r) for k, r in runs.items()}
    sweep_keys = sorted(k for k in runs if k.startswith("A_sweep_"))

    # ---- methods list (main experiment)
    methods = []
    for k in MAIN_METHODS + BASELINES:
        if k in metrics:
            methods.append(metrics[k])
        else:
            warn(f"main run {k} missing")
    # ---- summary
    n_seeds = max((m["n_seeds"] for m in methods if m["kind"] == "method"), default=0) or \
        max((m["n_seeds"] for m in methods), default=0)
    n_eval = max((s["n_eval_games"] for k in MAIN_METHODS + BASELINES if k in runs for s in runs[k]["seeds"]),
                 default=0)
    mm = [m for m in methods if m["kind"] == "method"]
    best = max(mm, key=lambda m: m["final_lines_mean"])["key"] if mm else None
    cfgA, cfgB = runs.get("A_main", {}).get("config", {}), runs.get("B_main", {}).get("config", {})
    eps_a = cfgA.get("epsilon", {})
    cpu = next((s["cpu"] for r in runs.values() for s in r["seeds"] if s["cpu"]), None)
    exps_summary = {}
    for ek, (_, _, keys) in EXPERIMENTS.items():
        have = [k for k in keys if k in metrics]
        if len(have) >= 2:  # same rule as experiments.json
            exps_summary[ek] = {"runs": [{"key": k, "final_lines_mean": metrics[k]["final_lines_mean"],
                                          "final_lines_std": metrics[k]["final_lines_std"],
                                          "n_seeds": metrics[k]["n_seeds"]} for k in have]}
    if sweep_keys:
        exps_summary["sweep_A"] = {"runs": [{"key": k, "final_lines_mean": metrics[k]["final_lines_mean"],
                                             "final_lines_std": metrics[k]["final_lines_std"],
                                             "n_seeds": metrics[k]["n_seeds"]} for k in sweep_keys]}
    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "n_seeds": n_seeds, "piece_cap": cfgA.get("piece_cap") or cfgB.get("piece_cap"),
        "eval_episodes": n_eval, "ma_window": MA_WINDOW, "threshold_rule": THRESHOLD_RULE,
        "methods": [{k: v for k, v in m.items() if k != "n_seeds"} for m in methods],
        "experiments": exps_summary, "best_method": best,
        "setup": {"gamma": cfgA.get("gamma"), "alpha_A": cfgA.get("alpha"), "alpha_B": cfgB.get("alpha"),
                  "episodes_A": cfgA.get("episodes"), "episodes_B": cfgB.get("episodes"),
                  "decay_d_A": eps_a.get("decay", eps_a.get("decay_d", eps_a.get("d"))),
                  "c_holes": cfgA.get("reward", {}).get("c_holes"), "c_bump": cfgA.get("reward", {}).get("c_bump"),
                  "n_actions": 40, "cpu": cpu},
    }
    summary = round_floats(summary)
    write_json(results / "summary.json", summary)
    write_json(web / "summary.json", summary)

    # ---- main curves
    print("Main curves")
    main_runs = [runs[k] for k in MAIN_METHODS if k in runs]
    base_runs = [runs[k] for k in BASELINES if k in runs]
    curves_json = {"ma_window": MA_WINDOW, "series": [], "baselines": []}
    if main_runs:
        plot_curves(media, "curves_main", "Learning curves: linear vs tabular Q-learning", main_runs, base_runs)
        for r in main_runs:
            cs = curve_stats(r)
            if cs is not None:
                curves_json["series"].append(series_json(r["key"], cs))
    for b in base_runs:
        m = metrics[b["key"]]
        curves_json["baselines"].append({"key": b["key"], "label": m["label"],
                                         "mean": round(m["final_lines_mean"], 4),
                                         "std": round(m["final_lines_std"], 4)})
    write_json(web / "curves.json", curves_json)

    # ---- experiments
    print("Experiments")
    findings = load_findings(Path(a.findings), metrics)
    exp_json = []
    for ek, (title, factor, keys) in EXPERIMENTS.items():
        have = [runs[k] for k in keys if k in runs]
        if len(have) < 2:
            warn(f"experiment {ek}: needs >= 2 runs, found {len(have)}; skipped")
            continue
        plot_curves(media, f"exp_{ek}", title, have, [])
        series = [series_json(r["key"], cs) for r in have if (cs := curve_stats(r)) is not None]
        exp_json.append({"key": ek, "title": title, "factor": factor, "finding": findings.get(ek),
                         "series": series,
                         "final": [{k: metrics[r["key"]][k] for k in
                                    ("key", "label", "final_lines_mean", "final_lines_std", "n_seeds")}
                                   for r in have]})
    if sweep_keys:
        plot_sweep(media, [runs[k] for k in sweep_keys])
        exp_json.append({"key": "sweep_A", "title": "Hyper-parameter sweep (linear Q)",
                         "factor": "alpha and gamma (seeds 101, 102)", "finding": findings.get("sweep_A"),
                         "series": [],
                         "final": [{k: metrics[x][k] for k in
                                    ("key", "label", "final_lines_mean", "final_lines_std", "n_seeds")}
                                   for x in sweep_keys]})
    else:
        warn("experiment sweep_A: no A_sweep_* runs; skipped")
    write_json(web / "experiments.json", {"experiments": exp_json})

    # ---- epsilon
    print("Epsilon")
    eps_series, eps_plot = [], []
    for k in ("A_main", "A_fast_decay"):
        if k in runs:
            e = next((s["epsilon"] for s in runs[k]["seeds"] if s["epsilon"] is not None), None)
            if e is not None:
                i = downsample_idx(len(e))
                eps_series.append({"key": k, "label": label(k), "episodes": [int(x) + 1 for x in i],
                                   "epsilon": r4(e[i])})
                eps_plot.append((k, e))
    if len(eps_plot) >= 1:
        plot_epsilon(media, eps_plot)
    else:
        warn("no epsilon data; epsilon plot skipped")
    write_json(web / "epsilon.json", {"series": eps_series})

    # ---- table
    table = results_table(methods, n_seeds, n_eval)
    (results / "results_table.md").write_text(table, encoding="utf-8")
    print("  wrote", results / "results_table.md")
    update_readme(Path(a.readme), table)

    # ---- print every number
    print("\n=== Numbers written ===")
    print(table)
    for k, m in metrics.items():
        print(f"{k:22s} lines {fmt(m['final_lines_mean'])} ± {fmt(m['final_lines_std'])} | pieces "
              f"{fmt(m['final_pieces_mean'])} ± {fmt(m['final_pieces_std'])} | ett {fmt(m['episodes_to_threshold_mean'], '.0f')}"
              f" ± {fmt(m['episodes_to_threshold_std'], '.0f')} | min {fmt(m['train_minutes_mean'])} | seeds {m['n_seeds']}")
    print("best_method:", best)
    for ek, f in findings.items():
        print(f"finding[{ek}]: {f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
