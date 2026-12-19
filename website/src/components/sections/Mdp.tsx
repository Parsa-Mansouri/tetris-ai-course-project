import { Section } from "../ui/Section";
import { Missing } from "../ui/Missing";
import { Reveal } from "../ui/motion";
import { Disclosure } from "../ui/Disclosure";
import { ExampleBoard } from "../ExampleBoard";
import { Loop } from "../explainers/mdp-Loop";
import { Placement } from "../explainers/mdp-Placement";
import type { ExampleBoard as ExampleData, Summary } from "@/lib/types";
import s from "../explainers/mdp.module.css";

export function MdpSection({ summary, example }: { summary: Summary | null; example: ExampleData | null }) {
  const st = summary?.setup;
  const n = st?.n_actions ?? 40;
  return (
    <Section id="mdp" num={2} title="From game to MDP">
      <Reveal>
        <p className="lead">Tetris is a loop of choices and rewards. Click a part.</p>
        <Loop gamma={st?.gamma} cap={summary?.piece_cap} nActions={n} />
      </Reveal>

      <Reveal className={s.block}>
        <h3 className={s.sub}>8 small moves, {n} placements</h3>
        <Placement board={example?.board ?? null} nActions={n}>
          <Disclosure summary="How it works">
            <p>
              The game has 8 raw moves: left, right, down, turn cw, turn ccw, hard drop, swap, no-op. We group them.
              One action means &ldquo;put the piece in this column with this turn&rdquo;, numbered <code>4x + r</code>.
              The spawn column in the demo is an example.
            </p>
          </Disclosure>
        </Placement>
      </Reveal>

      <Reveal className={s.block}>
        <h3 className={s.sub}>What the agent looks at</h3>
        {example ? <ExampleBoard data={example} /> : <Missing what="The example board" />}
      </Reveal>
    </Section>
  );
}
