import { Hero } from "@/components/sections/Hero";
import { Problem } from "@/components/sections/Problem";
import { MdpSection } from "@/components/sections/Mdp";
import { Methods } from "@/components/sections/Methods";
import { WatchSection } from "@/components/sections/Watch";
import { Results } from "@/components/sections/Results";
import { Experiments } from "@/components/sections/DesignChoices";
import { Failure } from "@/components/sections/Failure";
import { Team } from "@/components/sections/Team";
import { TopBar } from "@/components/TopBar";
import {
  loadCurves, loadEpsilon, loadExampleBoard, loadExperiments, loadLongGame, loadReplayIndex, loadSummary,
} from "@/lib/data";

// All data is read at build time from public/data/*.json.
export default function Home() {
  const summary = loadSummary();
  const curves = loadCurves();
  const experiments = loadExperiments();
  const epsilon = loadEpsilon();
  const example = loadExampleBoard();
  const replays = loadReplayIndex();
  const longGame = loadLongGame();

  return (
    <>
      <TopBar />
      <main id="top">
        <Hero summary={summary} replays={replays} />
        <Problem />
        <MdpSection summary={summary} example={example} />
        <Methods summary={summary} epsilon={epsilon} />
        <WatchSection replays={replays} summary={summary} longGame={longGame} />
        <Results summary={summary} curves={curves} />
        <Experiments data={experiments} />
        <Failure replays={replays} summary={summary} />
        <Team />
      </main>
      <footer className="footer">
        <div className="wrap">
          <p>Group 3, CMP4501, Bahçeşehir University, Fall 2026. Numbers on this page come from files made by our code (summary.json and others).</p>
          {summary && <p>Data generated: {summary.generated_at}</p>}
        </div>
      </footer>
    </>
  );
}
