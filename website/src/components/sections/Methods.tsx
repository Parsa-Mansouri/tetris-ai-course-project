import { Section } from "../ui/Section";
import { Disclosure } from "../ui/Disclosure";
import { Missing } from "../ui/Missing";
import { Reveal } from "../ui/motion";
import { MethodPair } from "./MethodPair";
import { Tex } from "../Math";
import { StepperA, StepperB } from "../explainers/methods-steppers";
import { Generalise } from "../explainers/methods-generalise";
import { Shaping } from "../explainers/methods-shaping";
import { Epsilon as EpsilonToy } from "../explainers/methods-epsilon";
import s from "./Methods.module.css";
import type { Epsilon, Summary } from "@/lib/types";

const SYMBOLS: [string, string][] = [
  ["s, a, s'", "board now, placement, board after"],
  ["R", "reward from the game"],
  ["\\gamma", "discount: how much the future counts"],
  ["\\alpha", "learning rate: step size of one update"],
  ["f_i(s,a)", "feature i of the board after the placement"],
  ["w_i", "weight of feature i (method A)"],
  ["\\varphi", "bins: maps features to one table cell (method B)"],
  ["\\Phi(s)", "board quality: fewer holes and flatter is higher"],
  ["F", "shaping bonus added to R"],
  ["\\varepsilon_k", "chance of a random move in episode k"],
];

export function Methods({ summary, epsilon }: { summary: Summary | null; epsilon: Epsilon | null }) {
  const st = summary?.setup;
  const e0 = epsilon?.series[0]?.epsilon;
  const eps0 = e0 && e0.length ? e0[0] : null;
  const epsMin = e0 && e0.length ? Math.min(...e0) : null;
  return (
    <Section id="methods" num={3} title="Two ways to remember">
      <Reveal><p className={s.lead}>Same Q-learning rule. A learns weights, B fills a table. Press Step to watch one update.</p></Reveal>

      <MethodPair
        a={<>
        <Reveal as="section" className={s.col} data-k="a">
          <p className={s.tag}>Method A</p>
          <h3 className="h3">Learns weights</h3>
          <p className={s.idea}>Q is a weighted sum of board features.</p>
          {st ? (
            <StepperA alpha0={st.alpha_A} gamma0={st.gamma} eq={
              <>
              <div className={s.eqWide}><Tex block label="Approximate Q-learning equations" tex={String.raw`\begin{aligned}
Q_w(s,a) &= \textstyle\sum_i w_i f_i(s,a)\\
\text{difference} &= \big[R + \gamma \max_{a'} Q_w(s',a')\big] - Q_w(s,a)\\
w_i &\leftarrow w_i + \alpha \cdot \text{difference} \cdot f_i(s,a)
\end{aligned}`} /></div>
              <div className={s.eqNarrow}><Tex block label="Approximate Q-learning equations" tex={String.raw`\begin{aligned}
Q_w(s,a) &= \textstyle\sum_i w_i f_i(s,a)\\
\text{difference} &= \big[R + \gamma \max_{a'} Q_w(s',a')\big] \\ &\quad - Q_w(s,a)\\
w_i &\leftarrow w_i + \alpha \cdot \text{difference} \cdot f_i(s,a)
\end{aligned}`} /></div>
            </>} />
          ) : <Missing what="The setup" />}
        </Reveal>
        </>}
        b={<>
        <Reveal as="section" className={s.col} delay={0.08} data-k="b">
          <p className={s.tag}>Method B</p>
          <h3 className="h3">Fills a table</h3>
          <p className={s.idea}>One Q value per bin combination.</p>
          {st ? (
            <StepperB alpha0={st.alpha_B} gamma0={st.gamma} eq={
              <Tex block label="Tabular Q-learning equations" tex={String.raw`\begin{aligned}
\text{sample} &= R + \gamma \max_{a'} Q(s',a')\\
Q(s,a) &\leftarrow (1-\alpha)\,Q(s,a) + \alpha \cdot \text{sample}\\
Q(s,a) &:= Q\big[\varphi(f(s,a))\big]
\end{aligned}`} />} />
          ) : <Missing what="The setup" />}
        </Reveal>
        </>}
      />

      <div className={s.why}>
        <Generalise head={<Reveal>
          <h3 className="h3">Why A wins: one lesson, many boards</h3>
          <p className={s.idea}>Teach both the same board. A shifts every bar. B changes one cell.</p>
        </Reveal>} />
      </div>

      <div className={s.two}>
        <Reveal as="section" className={s.col}>
          <p className={s.tag}>Both methods</p>
          <h3 className="h3">Reward shaping</h3>
          <p className={s.idea}>A small bonus for fewer holes and a flatter board.</p>
          {st ? (
            <Shaping ch={st.c_holes} cb={st.c_bump} gamma={st.gamma} eq={
              <Tex block label="Reward shaping equations" tex={String.raw`\begin{aligned}
F &= \gamma\,\Phi(s') - \Phi(s)\\
\Phi(s) &= -c_h \cdot \text{holes} - c_b \cdot \text{bumpiness}
\end{aligned}`} />} />
          ) : <Missing what="The setup" />}
        </Reveal>
        <Reveal as="section" className={s.col} delay={0.08}>
          <p className={s.tag}>Both methods</p>
          <h3 className="h3">Explore, then exploit</h3>
          <p className={s.idea}>Random moves early, best moves later.</p>
          {st && eps0 !== null && epsMin !== null ? (
            <EpsilonToy eps0={eps0} epsMin={epsMin} d={st.decay_d_A} episodes={st.episodes_A} eq={
              <Tex block label="Epsilon schedule" tex={String.raw`\varepsilon_k = \max\big(\varepsilon_{\min},\ \varepsilon_0 \, d^{\,k}\big)`} />} />
          ) : <Missing what="The epsilon schedule" />}
        </Reveal>
      </div>

      <div className={s.how}>
        <Disclosure summary="How it works: the symbols">
          <ul className={s.symbols}>
            {SYMBOLS.map(([k, v]) => <li key={k}><Tex tex={k} /> {v}</li>)}
          </ul>
          <p className={s.note}>
            Reward shaping is potential-based (Ng, Harada and Russell, 1999), so the best policy does not change.
            The worked examples use made-up numbers from our exam notes. Real settings and results are in the next sections.
          </p>
        </Disclosure>
      </div>
    </Section>
  );
}
