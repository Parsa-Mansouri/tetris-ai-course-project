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
