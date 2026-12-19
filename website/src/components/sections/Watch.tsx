import { Section } from "../ui/Section";
import { Missing } from "../ui/Missing";
import { ReplayPlayer } from "../ReplayPlayer";
import { LongGame } from "./LongGame";
import type { LongGame as LongGameData, ReplayIndexItem, Summary } from "@/lib/types";

export function WatchSection({ replays, summary, longGame }: { replays: ReplayIndexItem[] | null; summary: Summary | null; longGame?: LongGameData | null }) {
  const items = (replays ?? []).filter((r) => r.label !== "failure");
  const labels = Object.fromEntries((summary?.methods ?? []).map((m) => [m.key, m.label]));
  return (
    <Section id="watch" num={4} title="Watch it learn" tone="deep">
      <p className="lead">Same agent at three moments in training, the whole time-lapse, or one long game. Pick one, or race it against another.</p>
      {items.length > 0 ? (
        <ReplayPlayer items={items} methodLabels={labels} idPrefix="watch" pieceCap={summary?.piece_cap} allowRace />
      ) : <Missing what="The replay list" />}
      <LongGame data={longGame ?? null} pieceCap={summary?.piece_cap} />
    </Section>
  );
}
