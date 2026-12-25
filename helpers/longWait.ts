/** Most waits are over before this. Words that come and go faster than you can read them only look like a flash. */
export const LONG_WAIT_MS = 500;

/**
 * Tells everyone who is waiting once a wait is long enough to mention. Opening a page is often several waits in a
 * row, each with its own component, so a wait that starts as another ends carries on the same count.
 */
export function createLongWait(ms = LONG_WAIT_MS) {
  const waiting = new Set<() => void>();
  let long = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ending: ReturnType<typeof setTimeout> | undefined;

  return {
    subscribe(notify: () => void) {
      clearTimeout(ending);
      waiting.add(notify);
      timer ??= setTimeout(() => {
        long = true;
        waiting.forEach((n) => n());
      }, ms);
      return () => {
        waiting.delete(notify);
        if (waiting.size > 0) return;
        clearTimeout(ending);
        ending = setTimeout(() => {
          clearTimeout(timer);
          timer = undefined;
          long = false;
        });
      };
    },
    isLong: () => long,
  };
}
