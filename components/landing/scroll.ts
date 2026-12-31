import { clamp } from '@/components/landing/kit';
import { restingBid, restingFinal, restingU, type Spot } from '@/components/landing/story';

/* Where the page is scrolled to, as a place on the court, and where it comes to rest. */

/** The way from one stop to the next, in screens of scroll. */
export const LEG = 0.6;
/** How far into the way to the next stop the words go. */
export const LEAVE = 0.1;
/** How far down the way to a stop its words come up. */
export const arriveAt = (at: number) => (at > 0 ? 0.68 : 0.72);
/** How far through the last stop its code is ready to scan. */
export const CODE = 0.24;
/** How far through a sport its score is in and everything rests. */
export const SCORED = 0.76;

export const topOfLogo = (bar: HTMLElement) => bar.querySelector('button')!.getBoundingClientRect().top;
export const stopsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-stop]')];

/** Where the stops are down the page, in pixels. */
export type Layout = {
  /** A screen as the stylesheet counts it in `vh`. On a phone it stays the same while the address bar comes and goes. */
  screen: number;
  /** `dwell` is how much of a stop's height plays it. The rest is the way to the next one: `data-leg`, in screens. */
  stops: { top: number; height: number; dwell: number }[];
  /** The top of the footer. */
  end: number;
};
export function measure(root: HTMLElement): Layout {
  // The canvas is a screen tall. The plain page hides it, but has nothing to play either.
  const screen = root.querySelector('canvas')!.offsetHeight || window.innerHeight;
  const stops = stopsOf(root).map((el) => {
    const { top, height } = el.getBoundingClientRect();
    return { top: window.scrollY + top, height, dwell: Math.max(0, height - screen * Number(el.dataset.leg ?? 1)) };
  });
  return { screen, stops, end: window.scrollY + root.querySelector('footer')!.getBoundingClientRect().top };
}

/**
 * What the footer has slid over, with its top at `end`: nothing, the chapters, or the logo too. Only what is out of
 * sight altogether stops working, so nobody taps a button that is there and does nothing.
 */
export function coveredBy(end: number, logoTop: number, chaptersTop: number) {
  if (end <= logoTop) return 2;
  return end <= chaptersTop ? 1 : 0;
}

/** The stop at a scroll position, and how many pixels into it that is. */
function stopAt({ stops }: Layout, y: number) {
  const at = Math.max(
    0,
    stops.findLastIndex(({ top }) => top <= y),
  );
  return { at, into: Math.max(0, y - stops[at].top), ...stops[at] };
}

/** Reads a scroll position as a stop on the court, and how far through it we are. */
export function spotAt(layout: Layout, y: number): Spot {
  const { at, into, height, dwell } = stopAt(layout, y);
  if (into <= dwell) return { at, u: dwell > 0 ? into / dwell : 1, leg: 0 };
  const last = at === layout.stops.length - 1;
  return { at, u: 1, leg: last ? 0 : clamp((into - dwell) / (height - dwell)) };
}

/** A spot as one number that grows down the page: 2 for each stop, 1 for playing it and 1 for the way on. */
export const toLine = ({ at, u, leg }: Spot) => (leg > 0 ? at * 2 + 1 + leg : at * 2 + u);
export function fromLine(n: number): Spot {
  const at = Math.floor(n / 2);
  const rest = n - at * 2;
  return rest <= 1 ? { at, u: rest, leg: 0 } : { at, u: 1, leg: rest - 1 };
}

/** Where a page that stops here should come to rest, if the scene is only half there, as a number like `toLine`. */
export function restOn(at: number, u: number, leg: number): number | null {
  // The words of the next stop are up from here on, so its scene comes up with them.
  if (leg > arriveAt(at)) return restOn(at + 1, 0, 0) ?? (at + 1) * 2;
  // Until its words go, a stop that is being left goes back to how it ended.
  if (leg > 0) return leg < LEAVE ? at * 2 + 1 : null;
  if (at === 1) return 2 + restingBid(u);
  if (at === 2) return 4 + restingU(u);
  if (at === 3) return 6 + restingFinal(u);
  return at === 4 && u < CODE ? 8 + CODE : null;
}

/** A scroll position as a stop, how far through it, and how many screens past its end. */
export function keep(layout: Layout, y: number) {
  const { at, into, dwell } = stopAt(layout, y);
  return { at, u: dwell > 0 ? clamp(into / dwell) : 0, past: Math.max(0, into - dwell) / layout.screen };
}
/** The scroll position `keep` read, on a page that has changed since. */
export function topOf({ stops, screen }: Layout, { at, u, past }: ReturnType<typeof keep>) {
  return Math.round(stops[at].top + stops[at].dwell * u + past * screen);
}
