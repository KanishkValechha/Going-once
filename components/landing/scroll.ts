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

export const stopsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-stop]')];

/** How much of a section plays its stop, in pixels. The rest is the way to the next one: `data-leg`, in screens. */
export const dwellOf = (el: HTMLElement) => el.offsetHeight - window.innerHeight * Number(el.dataset.leg ?? 1);

/** Half covered, a link can no longer be read, so that is when it stops working. */
const middleOf = (el: HTMLElement) => {
  const { top, height } = el.getBoundingClientRect();
  return top + height / 2;
};
/** What the footer has slid over, with its top at `end`: nothing, the chapters, or the top bar too. */
export function coveredBy(end: number, barHeight: number, chapters: HTMLElement) {
  if (end < barHeight) return 2;
  return end < middleOf(chapters) ? 1 : 0;
}

/** Reads the scroll position as a stop on the court, and how far through it we are. */
export function readSpot(sections: HTMLElement[]): Spot {
  let spot: Spot = { at: 0, u: 0, leg: 0 };
  sections.forEach((el, i) => {
    const box = el.getBoundingClientRect();
    if (box.top > 0) return;
    const dwell = dwellOf(el);
    const into = -box.top;
    if (into <= dwell) spot = { at: i, u: dwell > 0 ? into / dwell : 1, leg: 0 };
    else if (i < sections.length - 1) spot = { at: i, u: 1, leg: clamp((into - dwell) / (box.height - dwell)) };
    else spot = { at: i, u: 1, leg: 0 };
  });
  return spot;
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

/** The scroll position as a stop, how far through it, and how many screens past its end. */
export function keep(sections: HTMLElement[]) {
  const at = Math.max(
    0,
    sections.findLastIndex((el) => el.getBoundingClientRect().top <= 0),
  );
  const { top } = sections[at].getBoundingClientRect();
  const dwell = dwellOf(sections[at]);
  return { at, u: dwell > 0 ? clamp(-top / dwell) : 0, past: Math.max(0, -top - dwell) / window.innerHeight };
}
/** The scroll position `keep` read, in a window that may have changed since. */
export function topOf(sections: HTMLElement[], { at, u, past }: ReturnType<typeof keep>) {
  const { top } = sections[at].getBoundingClientRect();
  return Math.round(window.scrollY + top + Math.max(0, dwellOf(sections[at])) * u + past * window.innerHeight);
}
