"""Tests for tetris_rl.record (rendering and replay format). No trained agent needed."""
import numpy as np

from tetris_rl.record import board_stats, render_example_board, render_frame, to_replay_board


def _board() -> np.ndarray:
    b = np.zeros((20, 10), dtype=int)
    b[19, :9] = 3
    b[18, 0] = 2
    b[19, 9] = 0  # empty cell under nothing -> not a hole
    b[18, 9] = 5
    return b


def test_frame_shape_even():
    f = render_frame(to_replay_board(_board()), 3, 12, "label")
    assert f.dtype == np.uint8 and f.ndim == 3 and f.shape[2] == 3
    assert f.shape[0] % 2 == 0 and f.shape[1] % 2 == 0
    assert f.shape[1] == 320 and 640 <= f.shape[0] <= 700


def test_replay_ids():
    r = to_replay_board(_board())
    assert r.min() == 0 and r.max() == 4  # library 5 -> 4, library 2 -> 1
    assert r[18, 0] == 1


def test_stats_and_example():
    st = board_stats(to_replay_board(_board()))
    assert st["holes"] == [[19, 9]]  # (18,9) filled above (19,9) empty
    assert st["heights"][0] == 2 and st["max_height"] == 2
    img = render_example_board(to_replay_board(_board()))
    assert img.shape[0] % 2 == 0 and img.shape[1] % 2 == 0


def test_median_seed(tmp_path):
    from tetris_rl.record import median_seed

    def make(seed: int, lines: int) -> None:
        d = tmp_path / "R" / f"seed{seed}"
        d.mkdir(parents=True)
        (d / "final_eval.csv").write_text(f"eval_seed,lines,pieces\n1,{lines},10\n", encoding="utf-8")

    for seed, lines in [(1, 30), (2, 10), (3, 20)]:
        make(seed, lines)
    assert median_seed(tmp_path, "R") == 3  # odd count: middle score (20)
    make(4, 40)
    assert median_seed(tmp_path, "R") == 3  # even count: lower middle (scores 10,20,30,40 -> 20)


def test_video_duration(tmp_path):
    import pytest
    pytest.importorskip("imageio")
    from tetris_rl.record import write_video

    fr = {"board": np.zeros((20, 10), dtype=int), "lines": 0, "piece": 0}
    for n in (1, 37, 501):
        d = write_video(tmp_path / f"v{n}.mp4", [fr] * n, "t")
        assert 10 <= d <= 20, (n, d)
        assert (tmp_path / f"v{n}.mp4").stat().st_size < 10e6


def test_timelapse(tmp_path):
    """Tiny fake run: 5 checkpoints of (untrained) agents, short games."""
    import json

    import pytest
    pytest.importorskip("imageio")
    import imageio.v2 as imageio
    from tetris_rl.agents import make_agent
    from tetris_rl.record import make_timelapse

    cfg = {"name": "T", "method": "approx_q", "episodes": 100, "piece_cap": 30, "gamma": 0.95,
           "alpha": 0.01, "epsilon": {"start": 1.0, "min": 0.01, "reach_frac": 0.65},
           "exploration": "epsilon_greedy", "explore_k": 1.0,
           "reward": {"shaped": True, "c_holes": 0.1, "c_bump": 0.02},
           "bins": {"holes": [1, 2, 3], "bumpiness": [3, 6, 10], "max_height": [5, 10, 15], "lines": [1, 2, 3, 4]},
           "eval": {"every": 30, "episodes": 2, "seed_base": 1000}}
    import yaml
    rdir = tmp_path / "results" / "T" / "seed1"
    rdir.mkdir(parents=True)
    (rdir / "config.yaml").write_text(yaml.safe_dump(cfg), encoding="utf-8")
    for pct in (0, 25, 50, 75, 100):
        make_agent(cfg, pct).save(str(rdir / f"ckpt_{pct:03d}.json"))
    media, web = tmp_path / "media", tmp_path / "web"
    entry = make_timelapse(tmp_path / "results", "T", 1, "T", media, web)
    mp4 = media / "clip_timelapse.mp4"
    assert mp4.exists() and mp4.stat().st_size < 10e6
    r = imageio.get_reader(str(mp4))
    dur = r.count_frames() / r.get_meta_data()["fps"]
    r.close()
    assert 15 <= dur <= 20, dur
    data = json.loads((web / "replays" / "timelapse.json").read_text(encoding="utf-8"))
    assert set(data) == {"method", "seed", "episode_seed", "stages"} and len(data["stages"]) == 5
    st = data["stages"][1]
    assert st["pct"] == 25 and st["episode"] == 25
    assert {"total_lines", "total_pieces", "frames"} <= set(st) and 2 <= len(st["frames"]) <= 40
    fr = st["frames"][0]
    assert len(fr["board"]) == 20 and len(fr["board"][0]) == 10 and {"lines", "piece"} <= set(fr)
    assert entry == {"label": "timelapse", "title": "Time-lapse of learning (0% to 100%)",
                     "method": "T", "file": "timelapse.json"}


def test_timelapse_skipped_with_few_checkpoints(tmp_path):
    from tetris_rl.record import make_timelapse
    (tmp_path / "R" / "seed1").mkdir(parents=True)
    assert make_timelapse(tmp_path, "R", 1, "R", tmp_path / "m", None) is None
