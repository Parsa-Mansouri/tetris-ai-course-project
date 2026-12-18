"""Agents. Use make_agent(cfg, seed) to build one from a config dict."""
from tetris_rl.agents.approx_q import ApproxQAgent
from tetris_rl.agents.heuristic_agent import HeuristicAgent
from tetris_rl.agents.random_agent import RandomAgent
from tetris_rl.agents.tabular_q import TabularQAgent

_AGENTS = {"approx_q": ApproxQAgent, "tabular_q": TabularQAgent,
           "random": RandomAgent, "heuristic": HeuristicAgent}


def make_agent(cfg: dict, seed: int):
    """Dispatch on cfg["method"]."""
    return _AGENTS[cfg["method"]](cfg, seed)
