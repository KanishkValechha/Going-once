const DOUBLE_TAP_MS = 500;

/**
 * Call this when a tap opens a question. The second tap of a double tap then does nothing, instead of answering the
 * question or closing it. Where that tap lands depends on the sport and the screen, so no layout is safe for all of them.
 */
export function ignoreSecondTap() {
  const listening = new AbortController();
  window.addEventListener('pointerdown', ignoreTap, { capture: true, signal: listening.signal });
  setTimeout(() => listening.abort(), DOUBLE_TAP_MS);
}

/** The click only comes when the finger lifts, however long that takes. If none comes, the next press ends the wait. */
function ignoreTap(press: PointerEvent) {
  ignore(press);
  const waiting = new AbortController();
  const options = { capture: true, once: true, signal: waiting.signal };
  window.addEventListener('click', ignore, options);
  window.addEventListener('pointerdown', () => waiting.abort(), options);
}

function ignore(event: Event) {
  event.preventDefault();
  event.stopPropagation();
}
