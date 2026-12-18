import {
  Experiments, Failure, Hero, MdpSection, Methods, Problem, Results, Team, WatchSection,
} from "@/components/Sections";
import {
  loadCurves, loadEpsilon, loadExampleBoard, loadExperiments, loadReplayIndex, loadSummary,
} from "@/lib/data";

// All data is read at build time from public/data/*.json.
export default function Home() {
  const summary = loadSummary();
  const curves = loadCurves();
  const experiments = loadExperiments();
  const epsilon = loadEpsilon();
  const example = loadExampleBoard();
  const replays = loadReplayIndex();
  const fake = summary?.generated_at.startsWith("FAKE") ?? false;

  return (
    <>
      {fake && (
        <div className="fake-bar" role="status">
          FAKE DATA: this build uses development fixtures. Do not publish.
        </div>
      )}
      <nav className="topnav" aria-label="Main">
        <div className="wrap topnav-in">
          <a className="brand" href="#top">Tetris RL</a>
          <div className="navlinks">
            <a href="#mdp">MDP</a>
            <a href="#methods">Methods</a>
            <a href="#watch">Watch</a>
            <a href="#results">Results</a>
            <a href="#fail">Failures</a>
          </div>
        </div>
      </nav>
      <main id="top">
        <Hero summary={summary} replays={replays} />
        <Problem />
        <MdpSection summary={summary} example={example} />
        <Methods summary={summary} epsilon={epsilon} />
        <WatchSection replays={replays} summary={summary} />
        <Results summary={summary} curves={curves} />
        <Experiments data={experiments} />
        <Failure replays={replays} summary={summary} />
        <Team />
      </main>
      <footer className="footer">
        <div className="wrap">
          <p>Group 3, CMP4501, Bahçeşehir University, Fall 2026. Numbers on this page come from files made by our code (summary.json and others).</p>
          {summary && !fake && <p>Data generated: {summary.generated_at}</p>}
        </div>
      </footer>
    </>
  );
}
