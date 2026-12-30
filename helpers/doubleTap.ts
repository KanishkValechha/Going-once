const DOUBLE_TAP_MS = 500;

/**
 * Call this when a tap opens a question. The second tap of a double tap then does nothing, instead of answering the
 * question or closing it. Where that tap lands depends on the sport and the screen, so no layout is safe for all of them.
 */
export function ignoreSecondTap() {
  const listening = new AbortController();
  const ignore = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  // A dialog already closes on the pointerdown of a click outside it.
  for (const type of ['pointerdown', 'click']) {
    window.addEventListener(type, ignore, { capture: true, signal: listening.signal });
  }
  setTimeout(() => listening.abort(), DOUBLE_TAP_MS);
}
