const DOUBLE_TAP_MS = 500;

/**
 * Call this when a tap opens a question. The second tap of a double tap then does nothing, instead of answering the
 * question or closing it. Where that tap lands depends on the sport and the screen, so no layout is safe for all of them.
 */
export function ignoreSecondTap() {
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  const stop = () => listening.abort();
  let timer = setTimeout(stop, DOUBLE_TAP_MS);

  function ignore(event: Event) {
    event.preventDefault();
    event.stopPropagation();
  }

  // A click outside a dialog closes it on pointerdown already.
  function ignorePress(event: PointerEvent) {
    ignore(event);
    // The click only comes when the finger lifts, so wait for that too.
    clearTimeout(timer);
    timer = setTimeout(stop, DOUBLE_TAP_MS);
  }

  function ignoreClick(event: MouseEvent) {
    const fromKeyboard = event.detail === 0;
    if (!fromKeyboard) ignore(event);
  }

  window.addEventListener('pointerdown', ignorePress, options);
  window.addEventListener('click', ignoreClick, options);
}
