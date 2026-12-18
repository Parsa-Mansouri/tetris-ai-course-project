"""Tests for tetris_rl/env.py: the fast wrapper must match the library exactly."""
import numpy as np

from tetris_rl.env import make_env, placement_features, random_legal_action, TetrisPlacementEnv


def test_fast_wrapper_matches_library():
    """Play the same random games with both wrappers; boards, masks and rewards must be identical."""
    for game in range(15):
        slow = TetrisPlacementEnv(piece_cap=500, fast=False)
        fast = TetrisPlacementEnv(piece_cap=500, fast=True)
        rng = np.random.default_rng(game)
        o1, i1 = slow.reset(seed=game + 1)
        o2, i2 = fast.reset(seed=game + 1)
        done = False
        while not done:
            assert np.array_equal(o1, o2)
            assert np.array_equal(i1["action_mask"], i2["action_mask"])
            assert np.array_equal(i1["board"], i2["board"])
            a = random_legal_action(i1["action_mask"], rng)
            o1, r1, t1, tr1, i1 = slow.step(a)
            o2, r2, t2, tr2, i2 = fast.step(a)
            assert (r1, t1, tr1) == (r2, t2, tr2)
            done = t1 or tr1


def test_lines_feature_matches_env():
    """The 'lines' feature of the chosen placement equals the lines the env really clears."""
    env = make_env(piece_cap=200)
    rng = np.random.default_rng(0)
    for game in range(10):
        obs, info = env.reset(seed=100 + game)
        done = False
        while not done:
            mask = info["action_mask"]
            # prefer placements that clear lines, to test that case too
            legal = np.flatnonzero(mask)
            clearing = [a for a in legal if obs[a, 4] > 0]
            a = int(clearing[0]) if clearing else random_legal_action(mask, rng)
            predicted = obs[a, 4]
            obs, r, term, trunc, info = env.step(a)
            if not term:
                assert predicted == info["lines_cleared"]
            done = term or trunc


def test_piece_cap_truncates():
    env = make_env(piece_cap=5)
    obs, info = env.reset(seed=1)
    for k in range(5):
        # heuristic-ish: lowest max height keeps the game alive
        legal = np.flatnonzero(info["action_mask"])
        a = int(legal[np.argmin(obs[legal, 1])])
        obs, r, term, trunc, info = env.step(a)
    assert trunc and not term and info["pieces"] == 5


def test_placement_features_topout_flag():
    boards = np.ones((2, 24, 18), dtype=np.uint8)
    boards[0] = 0  # all-zero board = game-ending placement
    boards[1, :-4, 4:-4] = 0
    current = boards[1].copy()
    f = placement_features(boards, current)
    assert f[0, 5] == 1 and np.all(f[0, :5] == 0)
    assert f[1, 5] == 0
