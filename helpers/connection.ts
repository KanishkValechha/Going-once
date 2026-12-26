import type { ConnectionState } from 'convex/browser';

/** `unreached`: never got through since the page opened. `lost`: it worked before. `slow`: still up, but a change is stuck. */
export type Trouble = 'unreached' | 'lost' | 'slow';

/** Convex tries again within a second or two, so most drops are over before this. */
export const PATIENCE_MS = 4000;
/** A slow phone can need longer than that for its first connection. */
const FIRST_PATIENCE_MS = 10_000;

/** Whether something sent now would leave this device. A socket can look open for a while after the wifi has gone. */
export function isUp(state: Pick<ConnectionState, 'isWebSocketConnected'>): boolean {
  return navigator.onLine && state.isWebSocketConnected;
}

type Link = {
  up: boolean;
  hasBeenUp: boolean;
  /** A first try has already failed. */
  hasFailed: boolean;
  /** Changes with no answer from the server yet. */
  waiting: number;
};

function troubleWith({ up, hasBeenUp, waiting }: Link): Trouble | null {
  if (!up) return hasBeenUp ? 'lost' : 'unreached';
  return waiting > 0 ? 'slow' : null;
}

/** Turns every change in the connection into the few worth telling people about. */
export function createConnectionWatch() {
  const listeners = new Set<() => void>();
  let trouble: Trouble | null = null;
  let shown: Trouble | null = null;
  let waiting = 0;
  let patience = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stopCounting() {
    clearTimeout(timer);
    timer = undefined;
  }
  function show(next: Trouble | null) {
    if (next === shown) return;
    shown = next;
    listeners.forEach((notify) => notify());
  }

  return {
    /** Call with every change. Time spent on another tab or app doesn't count, since phones cut the connection there. */
    update(link: Link, isVisible: boolean) {
      const before = trouble;
      const answered = link.waiting < waiting;
      waiting = link.waiting;
      trouble = troubleWith(link);

      // Being back up, or getting any answer, starts the wait over.
      const isFresh = trouble === 'slow' && (before !== 'slow' || answered);
      if (trouble === null || isFresh) {
        stopCounting();
        show(null);
      }
      if (trouble === null) return;
      if (shown) return show(trouble);

      const next = trouble === 'unreached' && !link.hasFailed ? FIRST_PATIENCE_MS : PATIENCE_MS;
      if (!isVisible || trouble !== before || next !== patience) stopCounting();
      patience = next;
      if (isVisible) timer ??= setTimeout(() => show(trouble), patience);
    },
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
    /** What to tell people right now, if anything. */
    current: () => shown,
  };
}
