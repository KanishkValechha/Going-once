const DOUBLE_TAP_MS = 500;

let ignoreUntil = 0;
let ignoringPress = false;

/**
 * Call this when a tap opens a question. The second tap of a double tap then does nothing, instead of answering the
 * question or closing it. Where that tap lands depends on the sport and the screen, so no layout is safe for all of them.
 */
export function ignoreSecondTap() {
  ignoreUntil = performance.now() + DOUBLE_TAP_MS;
}

function ignore(event: Event) {
  event.preventDefault();
  event.stopPropagation();
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (press) => {
      ignoringPress = press.timeStamp < ignoreUntil;
      if (ignoringPress) ignore(press);
    },
    { capture: true },
  );
  // The click belongs to the press before it, however late the finger lifts. A click from the keyboard has no `detail`.
  window.addEventListener(
    'click',
    (click) => {
      if (ignoringPress && click.detail > 0) ignore(click);
    },
    { capture: true },
  );
}
