// Static top bar. Not sticky, so it can never cover content while scrolling.
export function TopBar() {
  return (
    <div className="topbar">
      <div className="wrap topbar-in">
        <a href="#top">CMP4501 · Group 3</a>
        <nav aria-label="Sections">
          <a href="#problem">Problem</a>
          <a href="#mdp">MDP</a>
          <a href="#methods">Methods</a>
          <a href="#watch">Watch</a>
          <a href="#results">Results</a>
          <a href="#fail">Failures</a>
        </nav>
      </div>
    </div>
  );
}
