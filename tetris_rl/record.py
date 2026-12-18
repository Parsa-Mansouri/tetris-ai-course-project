"""Record greedy games of trained agents: replay JSON (website) + mp4 clips + board example.

Idea: a trained agent is just a saved weight file. We load it, let it play ONE game
with greedy actions (epsilon = 0, no learning), and store every board it produced.
The same frames are used for the website replays and for the videos.

CLI:
    python -m tetris_rl.record [--results results] [--summary results/summary.json]
                               [--media media] [--web website/public/data]
"""
from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path
from typing import Any

import numpy as np
import yaml
from PIL import Image, ImageDraw, ImageFont

from tetris_rl.env import make_env

# ---------------------------------------------------------------- drawing
# Contract palette: index 0 = I, 1 = O, 2 = T, 3 = S, 4 = Z, 5 = J, 6 = L.
# Replay cell value v (1..7) uses PALETTE[v - 1].
PALETTE = ["#3FC1D9", "#F2C94C", "#A66CFF", "#4CC38A", "#F2555A", "#4C7BF2", "#F2994A"]
BG = "#12141c"
GRID = "#1e222e"
HEADER_BG = "#0b0d13"
TEXT = "#e6e8ee"
ROWS, COLS = 20, 10
CELL = 32          # 10 * 32 = 320 px wide, 20 * 32 = 640 px high
HEADER = 40        # header strip height (even number)


def _hex(c: str) -> tuple[int, int, int]:
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))  # type: ignore[return-value]


def _font(size: int) -> ImageFont.ImageFont:
    """A readable font if available, else Pillow's built-in one."""
    for name in ("arial.ttf", "DejaVuSans.ttf", "segoeui.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_progress(d: ImageDraw.ImageDraw, right: int, y: int, current: int, total: int) -> None:
    """Small strip of `total` ticks ending at x=`right` (minus margin); ticks up to `current` are lit, `current` is bright."""
    tick, gap = 8, 3
    x = right - 8 - total * (tick + gap) + gap
    for i in range(total):
        color = "#ffffff" if i == current else (PALETTE[0] if i < current else "#2a2f3e")
        d.rectangle([x, y, x + tick - 1, y + 7], fill=_hex(color))
        x += tick + gap


def render_frame(board: np.ndarray, lines: int, pieces: int, label: str = "",
                 cell: int = CELL, header: int = HEADER,
                 progress: tuple[int, int] | None = None) -> np.ndarray:
    """Draw one board. board: (20, 10) ints, 0 = empty, 1..7 = piece colour index.

    Returns an RGB uint8 array (height, width, 3). Width and height are even (h264).
    """
    w, h = COLS * cell, ROWS * cell + header
    w, h = w + (w % 2), h + (h % 2)
    img = Image.new("RGB", (w, h), _hex(BG))
    d = ImageDraw.Draw(img)
    # header strip: label on the left, counters on the right
    if header > 0:
        d.rectangle([0, 0, w, header - 1], fill=_hex(HEADER_BG))
        f = _font(max(10, header // 3))
        d.text((8, 4), label, fill=_hex(TEXT), font=f)
        d.text((8, header // 2 + 1), f"lines {lines}  pieces {pieces}", fill=_hex(TEXT), font=f)
        if progress is not None:  # time-lapse: where are we in training?
            draw_progress(d, w, header - 14, *progress)
    # subtle grid
    for r in range(ROWS + 1):
        d.line([0, header + r * cell, COLS * cell, header + r * cell], fill=_hex(GRID))
    for c in range(COLS + 1):
        d.line([c * cell, header, c * cell, header + ROWS * cell], fill=_hex(GRID))
    # filled cells
    for r in range(ROWS):
        for c in range(COLS):
            v = int(board[r, c])
            if v > 0:
                x0, y0 = c * cell, header + r * cell
                d.rectangle([x0 + 1, y0 + 1, x0 + cell - 1, y0 + cell - 1],
                            fill=_hex(PALETTE[(v - 1) % 7]))
    return np.asarray(img)


def board_stats(board: np.ndarray) -> dict[str, Any]:
    """Heights, holes (list of [row, col]), bumpiness etc. of a (20, 10) board."""
    filled = board != 0
    heights = [int(ROWS - np.argmax(filled[:, c])) if filled[:, c].any() else 0 for c in range(COLS)]
    holes: list[list[int]] = []
    for c in range(COLS):
        seen = False
        for r in range(ROWS):
            if filled[r, c]:
                seen = True
            elif seen:
                holes.append([r, c])
    bump = int(sum(abs(heights[i] - heights[i + 1]) for i in range(COLS - 1)))
    return {"board": board.astype(int).tolist(), "heights": heights, "holes": holes,
            "bumpiness": bump, "agg_height": int(sum(heights)), "max_height": int(max(heights))}


def render_example_board(board: np.ndarray, label: str = "") -> np.ndarray:
    """Board with holes outlined (white boxes) and column heights written under it."""
    cell, footer = CELL, 30
    base = Image.fromarray(render_frame(board, 0, 0, "", cell, header=0))
    base = base.crop((0, 0, COLS * cell, ROWS * cell))
    img = Image.new("RGB", (COLS * cell, ROWS * cell + footer), _hex(HEADER_BG))
    img.paste(base, (0, 0))
    d = ImageDraw.Draw(img)
    st = board_stats(board)
    for r, c in st["holes"]:
        d.rectangle([c * cell + 2, r * cell + 2, c * cell + cell - 2, r * cell + cell - 2],
                    outline=_hex("#ffffff"), width=2)
    f = _font(15)
    for c, hgt in enumerate(st["heights"]):
        if hgt > 0:  # little marker at the top of the column
            y = (ROWS - hgt) * cell
            d.line([c * cell + 3, y, c * cell + cell - 3, y], fill=_hex("#ffffff"), width=2)
        d.text((c * cell + cell // 2 - 5, ROWS * cell + 6), str(hgt), fill=_hex(TEXT), font=f)
    w, h = img.size
    return np.asarray(img.crop((0, 0, w - w % 2, h - h % 2)))


# ---------------------------------------------------------------- playing
def to_replay_board(board: np.ndarray) -> np.ndarray:
    """Library ids 2..8 -> contract ids 1..7 (v - 1); empty stays 0."""
    return np.where(board > 0, board - 1, 0).astype(int)


def play_game(cfg: dict, ckpt: Path, agent_seed: int, game_seed: int) -> dict[str, Any]:
    """One greedy game. Returns {"frames": [...], "lines": n, "pieces": n}.

    No learning here: we only call agent.act(..., greedy=True).
    """
    from tetris_rl.agents import make_agent  # imported here so the module loads without agents

    agent = make_agent(cfg, agent_seed)
    agent.load(str(ckpt))
    env = make_env(piece_cap=int(cfg.get("piece_cap", 500)))
    obs, info = env.reset(seed=game_seed)
    frames = [{"board": to_replay_board(info["board"]), "lines": 0, "piece": 0}]
    total = 0
    while True:
        a = agent.act(obs, info["action_mask"], True)
        obs, _, term, trunc, info = env.step(a)
        total += int(info["lines_cleared"])
        frames.append({"board": to_replay_board(info["board"]), "lines": total, "piece": info["pieces"]})
        if term or trunc:
            break
    env.close()
    return {"frames": frames, "lines": total, "pieces": frames[-1]["piece"]}


# ---------------------------------------------------------------- video
def write_video(path: Path, frames: list[dict], label: str) -> float:
    """Write an mp4 (libx264, yuv420p) of 10-20 s. Returns duration in seconds."""
    import imageio.v2 as imageio

    n = len(frames)
    if n > 450:  # very long game: subsample evenly to 450 frames (15 s at 30 fps)
        idx = np.linspace(0, n - 1, 450).round().astype(int)
        frames = [frames[i] for i in idx]
        n = len(frames)
    fps = int(min(30, max(2, round(n / 15))))
    repeat = max(1, int(np.ceil(10 * fps / n)))  # very short game: show frames longer
    path.parent.mkdir(parents=True, exist_ok=True)
    with imageio.get_writer(str(path), fps=fps, codec="libx264", pixelformat="yuv420p",
                            macro_block_size=2, ffmpeg_log_level="error") as w:
        last = None
        for fr in frames:
            last = render_frame(fr["board"], fr["lines"], fr["piece"], label)
            for _ in range(repeat):
                w.append_data(last)
        for _ in range(fps):  # hold the last frame ~1 s
            w.append_data(last)
    return (n * repeat + fps) / fps


# ---------------------------------------------------------------- time-lapse
def render_title_card(pct: int, episode: int, stage: int, n_stages: int) -> np.ndarray:
    """Full-size card shown before each stage: 'Training 30%' / 'episode 450' + progress strip."""
    w, h = COLS * CELL, ROWS * CELL + HEADER
    img = Image.new("RGB", (w, h), _hex(BG))
    d = ImageDraw.Draw(img)
    big, small = _font(44), _font(24)
    d.text((w // 2, h // 2 - 30), f"Training {pct}%", fill=_hex(TEXT), font=big, anchor="mm")
    d.text((w // 2, h // 2 + 25), f"episode {episode}", fill=_hex(PALETTE[0]), font=small, anchor="mm")
    draw_progress(d, (w + n_stages * 11) // 2 + 8, h // 2 + 80, stage, n_stages)  # centred
    return np.asarray(img)


def list_checkpoints(rdir: Path) -> list[tuple[int, Path]]:
    """All ckpt_XXX.json files of a run as (percent, path), ascending."""
    found = [(int(f.stem[5:]), f) for f in rdir.glob("ckpt_*.json") if f.stem[5:].isdigit()]
    return sorted(found)


def subsample(items: list, k: int) -> list:
    """k items spread evenly over the list, always including first and last (repeats if k > len)."""
    idx = np.linspace(0, len(items) - 1, k).round().astype(int)
    return [items[i] for i in idx]


def make_timelapse(results: Path, run: str, seed: int, label: str, media: Path,
                   web: Path | None) -> dict[str, Any] | None:
    """One greedy game per checkpoint (same game seed) -> clip_timelapse.mp4 + timelapse.json.

    Returns the replays/index.json entry, or None if fewer than 3 checkpoints exist.
    """
    import imageio.v2 as imageio

    rdir = results / run / f"seed{seed}"
    ckpts = list_checkpoints(rdir)
    if len(ckpts) < 3:
        print(f"timelapse: skipped, only {len(ckpts)} checkpoint(s) in {rdir} (need >= 3)")
        return None
    cfg = yaml.safe_load((rdir / "config.yaml").read_text(encoding="utf-8"))
    game_seed = int(cfg["eval"]["seed_base"]) + 1          # same seed as the other clips
    n_ep = int(cfg["episodes"])
    n = len(ckpts)
    # time budget: ~18 s in total; a stage = title card (0.5 s) + its game (rest)
    fps = 15
    title_n = round(0.5 * fps)
    game_n = max(2, round((18.0 / n - 0.5) * fps))          # 11 stages -> 17 frames (~1.1 s)
    out = media / "clip_timelapse.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    stages: list[dict[str, Any]] = []
    print(f"timelapse: {run} seed{seed} game_seed={game_seed}, {n} stages")
    with imageio.get_writer(str(out), fps=fps, codec="libx264", pixelformat="yuv420p",
                            macro_block_size=2, ffmpeg_log_level="error") as w:
        for i, (pct, path) in enumerate(ckpts):
            episode = int(round(pct / 100 * n_ep))
            g = play_game(cfg, path, seed, game_seed)
            card = render_title_card(pct, episode, i, n)
            for _ in range(title_n):
                w.append_data(card)
            head = f"{label} - {pct}% (ep {episode})"
            for fr in subsample(g["frames"], game_n):
                w.append_data(render_frame(fr["board"], fr["lines"], fr["piece"], head,
                                           progress=(i, n)))
            stages.append({"pct": pct, "episode": episode, "total_lines": g["lines"],
                           "total_pieces": g["pieces"],
                           "frames": [{"board": f["board"].tolist(), "lines": f["lines"], "piece": f["piece"]}
                                      for f in subsample(g["frames"], min(40, len(g["frames"])))]})
            print(f"  stage {pct:3d}%  episode {episode:5d}  lines {g['lines']:4d}  pieces {g['pieces']:4d}")
    dur = n * (title_n + game_n) / fps
    print(f"timelapse: {out} {out.stat().st_size / 1e6:.2f} MB {dur:.1f}s")
    if web is None:
        return None
    data = {"method": run, "seed": seed, "episode_seed": game_seed, "stages": stages}
    (web / "replays").mkdir(parents=True, exist_ok=True)
    jp = web / "replays" / "timelapse.json"
    jp.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"timelapse: {jp} {jp.stat().st_size / 1e3:.0f} kB")
    return {"label": "timelapse", "title": "Time-lapse of learning (0% to 100%)",
            "method": run, "file": "timelapse.json"}


# ---------------------------------------------------------------- results helpers
def read_final_eval(path: Path) -> list[tuple[int, int, int]]:
    with open(path, newline="") as f:
        return [(int(r["eval_seed"]), int(r["lines"]), int(r["pieces"])) for r in csv.DictReader(f)]


def median_seed(results: Path, run: str) -> int:
    """Seed whose final mean lines is the median over seeds (lower middle if even count)."""
    scores = []
    for d in sorted(results.glob(f"{run}/seed*")):
        fe = d / "final_eval.csv"
        if fe.exists():
            scores.append((float(np.mean([r[1] for r in read_final_eval(fe)])), int(d.name[4:])))
    if not scores:
        raise FileNotFoundError(f"no final_eval.csv under {results / run}")
    scores.sort()
    return scores[(len(scores) - 1) // 2][1]


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--results", default="results")
    p.add_argument("--summary", default="results/summary.json")
    p.add_argument("--media", default="media")
    p.add_argument("--web", default="website/public/data")
    args = p.parse_args()
    results, media, web = Path(args.results), Path(args.media), Path(args.web)
    summary = json.loads(Path(args.summary).read_text(encoding="utf-8"))
    labels = {m["key"]: m["label"] for m in summary["methods"]}
    best = summary["best_method"]
    other = "B_main" if best == "A_main" else "A_main"

    # (label, run, checkpoint file, title, video label)
    plan = [
        ("early", best, "ckpt_010.json", "Early (10% of training)", "early"),
        ("middle", best, "ckpt_050.json", "Middle (50% of training)", "middle"),
        ("final", best, "ckpt_100.json", "Final (100% of training)", "final"),
        ("other_final", other, "ckpt_100.json", "Other method, final", "final"),
        ("failure", best, "ckpt_100.json", "Failure case (shortest final game)", "worst game"),
    ]
    seeds = {run: median_seed(results, run) for run in (best, other)}
    (web / "replays").mkdir(parents=True, exist_ok=True)
    media.mkdir(parents=True, exist_ok=True)
    index, final_game = [], None
    for label, run, ckpt_name, title, vlabel in plan:
        seed = seeds[run]
        rdir = results / run / f"seed{seed}"
        cfg = yaml.safe_load((rdir / "config.yaml").read_text(encoding="utf-8"))
        game_seed = int(cfg["eval"]["seed_base"]) + 1
        t0 = time.time()
        if label == "failure":
            # Do NOT take the shortest game from final_eval.csv: greedy ties are broken at
            # random with the agent's rng, and train.py's rng had moved on during training,
            # so a replay with a fresh agent plays different moves. Instead replay every
            # eval seed with the loaded agent and keep the really shortest game (tie: lowest seed).
            base = int(cfg["eval"]["seed_base"])
            games = [(s_, play_game(cfg, rdir / ckpt_name, seed, s_))
                     for s_ in range(base + 1, base + 1 + int(cfg["eval"]["episodes"]))]
            game_seed, g = min(games, key=lambda t: (t[1]["pieces"], t[0]))
        else:
            g = play_game(cfg, rdir / ckpt_name, seed, game_seed)
        if label == "final":
            final_game = g
        nice = labels.get(run, run)
        dur = write_video(media / f"clip_{label}.mp4", g["frames"], f"{nice} - {vlabel}")
        # NOTE: lines/pieces come from this replay. They can differ from final_eval.csv for the
        # same seed (random tie-breaking, different rng state). Do not cross-check them.
        replay = {"label": label, "method": run, "seed": seed, "episode_seed": game_seed,
                  "total_lines": g["lines"], "total_pieces": g["pieces"],
                  "frames": [{"board": f["board"].tolist(), "lines": f["lines"], "piece": f["piece"]}
                             for f in g["frames"]]}
        rp = web / "replays" / f"{label}.json"
        rp.write_text(json.dumps(replay, separators=(",", ":")), encoding="utf-8")
        index.append({"label": label, "title": title, "method": run, "file": f"{label}.json",
                      "lines": g["lines"], "pieces": g["pieces"]})
        mp4 = media / f"clip_{label}.mp4"
        mb = mp4.stat().st_size / 1e6
        warn = "  WARNING: >= 10 MB" if mb >= 10 else ""
        print(f"{label:12s} {run} seed{seed} game_seed={game_seed} lines={g['lines']} pieces={g['pieces']} "
              f"| {mp4} {mb:.2f} MB {dur:.1f}s | {rp} {rp.stat().st_size / 1e3:.0f} kB "
              f"({time.time() - t0:.1f}s){warn}")
    entry = make_timelapse(results, best, seeds[best], labels.get(best, best), media, web)
    if entry is not None:
        index.append(entry)
    (web / "replays" / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")

    # board example: a mid-game board of the final game, preferably one that has holes
    assert final_game is not None
    fr = final_game["frames"]
    lo, hi = len(fr) // 3, max(len(fr) // 3 + 1, 4 * len(fr) // 5)
    cands = [i for i in range(lo, hi) if board_stats(fr[i]["board"])["holes"]]
    pick = cands[len(cands) // 2] if cands else len(fr) // 2
    board = fr[pick]["board"]
    Image.fromarray(render_example_board(board)).save(media / "board_example.png")
    st = board_stats(board)
    ex = {k: st[k] for k in ("board", "heights", "holes", "bumpiness", "agg_height", "max_height")}
    (web / "example_board.json").write_text(json.dumps(ex, separators=(",", ":")), encoding="utf-8")
    print("note: replay lines/pieces are a fresh greedy replay; they may differ from final_eval.csv (rng ties).")
    print(f"board_example frame {pick}: {media / 'board_example.png'}, {web / 'example_board.json'}")


if __name__ == "__main__":
    main()
