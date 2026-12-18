| Method | Final lines (mean ± std) | Pieces placed (mean ± std) | Episodes to threshold | Train time (min) |
|---|---|---|---|---|
| Approximate Q-learning (linear) | 166.0 ± 55.9 | 430.2 ± 130.4 | 480 ± 223 | 26.2 |
| Tabular Q-learning (afterstate bins) | 0.1 ± 0.1 | 31.6 ± 0.6 | 900 ± 0 | 6.2 |
| Random agent | 0.0 ± 0.0 | 19.3 ± 0.5 | - | - |
| Heuristic (fewest holes) | 12.1 ± 0.0 | 58.2 ± 0.0 | - | - |

*Mean ± std over 5 seeds (std over the per-seed means, ddof=0), each seed scored on 20 greedy evaluation games. 5 seeds x 20 greedy eval games. Threshold: first evaluation whose mean lines >= 50% of that seed's final mean lines.*
