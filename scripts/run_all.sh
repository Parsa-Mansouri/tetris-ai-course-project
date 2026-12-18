#!/usr/bin/env bash
# Full pipeline, in order. Run from the repo root:  bash scripts/run_all.sh
# Finished runs are skipped, so you can stop and start again.
set -euo pipefail
PY=".venv/Scripts/python"   # on Linux/Mac use .venv/bin/python

# 1. Train / evaluate every run in configs/runs.yaml (results/<name>/seed<s>/...)
$PY scripts/run_all.py --workers 12 --out results

# 2. Make summary.json, plots (media/), website data and the README tables
$PY scripts/make_report_assets.py --results results --media media --web website/public/data --readme README.md

# 3. Make the replay videos and replay JSON files from the checkpoints
$PY -m tetris_rl.record --results results --summary results/summary.json --media media --web website/public/data
