import { Section } from "../ui/Section";
import { Reveal } from "../ui/motion";
import { StateSpace } from "../explainers/problem-StateSpace";
import { Bag } from "../explainers/problem-Bag";
import { Delay } from "../explainers/problem-Delay";
import { loadSummary } from "@/lib/data";
import s from "../explainers/problem.module.css";

export function Problem() {
  const gamma = loadSummary()?.setup.gamma;
  return (
    <Section id="problem" num={1} title="The problem in plain words">
      <Reveal>
        <p className="lead">
          Pieces fall. You turn them and drop them. Full rows vanish for points. Stack to the top and you lose.
        </p>
      </Reveal>
      <div className={s.grid}>
        <Reveal as="div" className={`${s.card} ${s.cardWide}`}>
          <h3 className={s.title}>Too many boards</h3>
          <StateSpace />
        </Reveal>
        <Reveal as="div" className={s.card} delay={0.08}>
          <h3 className={s.title}>Random pieces</h3>
          <Bag />
          <p className={s.cap}>The next piece is a draw from a shuffled bag of 7. The same move can meet different futures.</p>
        </Reveal>
        <Reveal as="div" className={s.card} delay={0.16}>
          <h3 className={s.title}>Late reward</h3>
          <Delay gamma={gamma} />
          <p className={s.cap}>A bad placement pays off, or costs, many moves later. The agent must link them.</p>
        </Reveal>
      </div>
    </Section>
  );
}
