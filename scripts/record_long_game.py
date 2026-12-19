"""Record one long game of a trained agent with a higher piece cap.

Training and evaluation stop a game at 500 pieces. This script raises that cap
(default 1000) to see whether the final agent keeps going. No learning happens
here: the agent only acts greedily.

Writes:
  media/clip_long_<pieces>.mp4               every placement, sped up
  website/public/data/replays/long_<N>.json  sampled frames (only with --replay)

Example:
  python scripts/record_long_game.py --run A_main --seed 1 --pieces 1000
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from tetris_rl.record import play_game, render_frame  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--run", default="A_main")
    p.add_argument("--seed", type=int, default=1, help="training seed of the checkpoint")
    p.add_argument("--pieces", type=int, default=1000, help="piece cap for this game")
    p.add_argument("--game-seed", type=int, default=10000001, help="seed of the piece order")
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--replay", action="store_true", help="also write a replay JSON for the website")
    p.add_argument("--survival-cap", type=int, default=0,
                   help="if > 0: also play --survival-games games with this cap (no video) and save the numbers")
    p.add_argument("--survival-games", type=int, default=3)
    a = p.parse_args()

    rdir = ROOT / "results" / a.run / f"seed{a.seed}"
    cfg = yaml.safe_load((rdir / "config.yaml").read_text())
    cfg["piece_cap"] = a.pieces
    game = play_game(cfg, rdir / "ckpt_100.json", a.seed, a.game_seed)
    frames = game["frames"]
    print(f"{a.run} seed{a.seed} game_seed={a.game_seed} cap={a.pieces}: "
          f"lines={game['lines']} pieces={game['pieces']} "
          f"({'reached the cap' if game['pieces'] >= a.pieces else 'game over'})")

    import imageio.v2 as imageio

    out = ROOT / "media" / f"clip_long_{a.pieces}.mp4"
    label = f"final agent, {a.pieces}-piece game"
    with imageio.get_writer(str(out), fps=a.fps, codec="libx264", pixelformat="yuv420p",
                            macro_block_size=2, ffmpeg_log_level="error") as w:
        last = None
        for fr in frames:  # one video frame per placed piece
            last = render_frame(fr["board"], fr["lines"], fr["piece"], label)
            w.append_data(last)
        for _ in range(2 * a.fps):  # hold the last frame 2 s
            w.append_data(last)
    secs = (len(frames) + 2 * a.fps) / a.fps
    print(f"wrote {out.relative_to(ROOT)}  {out.stat().st_size / 1e6:.2f} MB  {secs:.1f} s")

    if a.replay:
        step = max(1, len(frames) // 400)  # keep the JSON small
        keep = frames[::step] + ([frames[-1]] if (len(frames) - 1) % step else [])
        rep = {"label": f"long_{a.pieces}", "method": a.run, "seed": a.seed, "game_seed": a.game_seed,
               "lines": game["lines"], "pieces": game["pieces"],
               "frames": [{"board": np.asarray(f["board"]).tolist(), "lines": f["lines"], "piece": f["piece"]}
                          for f in keep]}
        jp = ROOT / "website" / "public" / "data" / "replays" / f"long_{a.pieces}.json"
        jp.write_text(json.dumps(rep, separators=(",", ":")))
        print(f"wrote {jp.relative_to(ROOT)}  {jp.stat().st_size / 1e3:.0f} kB")
        # add (or replace) its entry in the replay index the website reads
        ip = jp.parent / "index.json"
        idx = [e for e in json.loads(ip.read_text()) if e["label"] != rep["label"]]
        idx.append({"label": rep["label"], "title": f"Long game ({a.pieces} pieces)", "method": a.run,
                    "file": jp.name, "lines": game["lines"], "pieces": game["pieces"]})
        ip.write_text(json.dumps(idx, separators=(",", ":")))

    long = {"run": a.run, "seed": a.seed, "video": {"cap": a.pieces, "game_seed": a.game_seed,
            "lines": game["lines"], "pieces": game["pieces"], "max_lines": a.pieces * 4 // 10}}
    if a.survival_cap > 0:
        cfg["piece_cap"] = a.survival_cap
        games = []
        for k in range(a.survival_games):
            gs = a.game_seed + k
            g = play_game(cfg, rdir / "ckpt_100.json", a.seed, gs)
            games.append({"game_seed": gs, "lines": g["lines"], "pieces": g["pieces"]})
            print(f"survival cap={a.survival_cap} game_seed={gs}: lines={g['lines']} pieces={g['pieces']}")
        long["survival"] = {"cap": a.survival_cap, "max_lines": a.survival_cap * 4 // 10, "games": games}
    for out_json in (ROOT / "results" / "long_game.json", ROOT / "website" / "public" / "data" / "long_game.json"):
        out_json.write_text(json.dumps(long, indent=1))
        print(f"wrote {out_json.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
