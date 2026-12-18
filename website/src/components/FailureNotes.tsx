"use client";

import { boardStats } from "@/lib/format";
import { useReplay } from "@/lib/replay";

// Reads the failure replay and states facts about its last board.
// Numbers come from the data: nothing is typed in by hand.
export function FailureNotes({ file, bestMean, bestLabel }: { file: string; bestMean: number | null; bestLabel: string | null }) {
  const state = useReplay(file);
  if (state.status === "loading") return <p className="notes-line">Reading the replay...</p>;
  if (state.status === "error") return <p className="notes-line">The replay could not be loaded, so the numbers are missing.</p>;
  const { replay } = state;
  const last = replay.frames[replay.frames.length - 1];
  const s = boardStats(last.board);
  return (
    <p className="notes-line">
      This game ended after <strong>{replay.total_pieces} pieces</strong> and{" "}
      <strong>{replay.total_lines} lines</strong>.
      {bestMean !== null && bestLabel && replay.total_lines < bestMean && (
        <> The best method clears {bestMean.toFixed(1)} lines on average ({bestLabel}), so this is one of its weak games.</>
      )}{" "}
      On the last board the stack was <strong>{s.maxHeight} of 20 rows</strong> high and had{" "}
      <strong>{s.holes} holes</strong>.
    </p>
  );
}
