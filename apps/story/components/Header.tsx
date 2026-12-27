// The wordmark and the lantern artwork. The lantern is lit once on load and dims while the alarm
// clips (c2 and c3) are on screen: Driver sets data-lantern on <html>, and the CSS does the rest.
export function Header() {
  return (
    <header id="top">
      <span className="mark">Belaku™</span>
      <span className="lantern" aria-hidden="true">
        <img className="unlit" src="/lantern-unlit-s.webp" alt="" width={34} height={40} />
        <img className="lit" src="/lantern-lit-s.webp" alt="" width={34} height={40} />
      </span>
    </header>
  );
}
