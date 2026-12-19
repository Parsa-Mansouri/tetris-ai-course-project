// Build-time data loading. Runs only in server components (needs fs).
// Every loader returns null when a file is missing, so the page never crashes.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type {
  Curves, Epsilon, ExampleBoard, Experiments, LongGame, ReplayIndexItem, Summary,
} from "./types";

const DIR = path.join(process.cwd(), "public", "data");

function readJson<T>(file: string): T | null {
  const p = path.join(DIR, file);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as T;
  } catch {
    return null;
  }
}

export const loadSummary = () => readJson<Summary>("summary.json");
export const loadCurves = () => readJson<Curves>("curves.json");
export const loadExperiments = () => readJson<Experiments>("experiments.json");
export const loadEpsilon = () => readJson<Epsilon>("epsilon.json");
export const loadExampleBoard = () => readJson<ExampleBoard>("example_board.json");
export const loadReplayIndex = () => readJson<ReplayIndexItem[]>("replays/index.json");
export const loadLongGame = () => readJson<LongGame>("long_game.json");
