import type { LongGame as LongGameData } from "@/lib/types";
import s from "./LongGame.module.css";

const num = (x: number) => String(x);

// "How long can it go?" Reads everything from long_game.json; renders nothing if it is missing.
export function LongGame({ data, pieceCap }: { data: LongGameData | null; pieceCap?: number }) {
  if (!data || !data.video || !data.survival?.games?.length) return null;
  const { video, survival } = data;
  const games = survival.games;
  const survived = games.filter((g) => g.pieces >= survival.cap).length;
  const lines = games.map((g) => g.lines);
  const lo = Math.min(...lines);
  const hi = Math.max(...lines);
  const range = lo === hi ? num(lo) : `${num(lo)} to ${num(hi)}`;
  return (
    <div className={s.wrap}>
      <h3 className={s.title}>How long can it go?</h3>
      <dl className={s.grid}>
        <div className={s.cell}>
          <dt>Long game replay, {num(video.cap)} pieces</dt>
          <dd><b>{num(video.lines)}</b> of {num(video.max_lines)} lines</dd>
        </div>
        <div className={s.cell}>
          <dt>Survival test, {num(survival.cap)} pieces</dt>
          <dd><b>{survived}</b> of {games.length} games survived</dd>
          <dd className={s.sub}>{range} of {num(survival.max_lines)} lines</dd>
        </div>
      </dl>
      <p className={s.note}>{pieceCap ? `Training and evaluation stop at ${num(pieceCap)} pieces` : "Training and evaluation stop at a piece cap"}, so the cap limits the score, not the agent.</p>
    </div>
  );
}
