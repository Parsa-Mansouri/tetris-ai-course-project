import { Section } from "../ui/Section";
import { Missing } from "../ui/Missing";
import { FailureStudy } from "../FailureNotes";
import type { ReplayIndexItem, Summary } from "@/lib/types";

export function Failure({ replays, summary }: { replays: ReplayIndexItem[] | null; summary: Summary | null }) {
  const item = replays?.find((r) => r.label === "failure") ?? null;
  const labels = Object.fromEntries((summary?.methods ?? []).map((m) => [m.key, m.label]));
  const best = summary?.methods.find((m) => m.key === summary.best_method) ?? null;
  return (
    <Section id="fail" num={7} title="Where it fails" tone="deep">
      <p className="lead" style={{ marginBottom: "var(--s-5)" }}>Its shortest game. Scrub it, then tap a reason.</p>
      {item ? (
        <FailureStudy
          item={item}
          methodLabels={labels}
          pieceCap={summary?.piece_cap}
          bestMean={best?.final_lines_mean ?? null}
          bestLabel={best?.label ?? null}
        />
      ) : <Missing what="The failure replay" />}
    </Section>
  );
}
