import type { RefObject } from 'react';
import { clamp, ease, lerp, span } from '@/components/landing/kit';
import { BEATS, FINAL_BEATS, OWN, beatAt, gameAt, hasScored, pose, type Spot } from '@/components/landing/story';
import type { Room } from '@/components/landing/court/frame';
import { followScroll, type Asked, type Court } from '@/components/landing/followScroll';
import { LEAVE, arriveAt, coveredBy, fromLine, keep, stopsOf, topOf, topOfLogo } from '@/components/landing/scroll';

/** Seconds words take to fade. It runs on a clock, so wherever the page stops they are never left half there. */
const FADE = 0.2;

type Page = {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  bar: HTMLElement;
  chapters: HTMLElement;
  caption: HTMLElement;
};
/** What is on show in this frame, for the words to match. */
export type Showing = {
  stop: number;
  beat: number;
  game: number;
  scored: boolean;
  chase: number;
  /** The upper of the two stops the ball is between, and whether it is on the way back up. Null while it is at one. */
  between: { at: number; back: boolean } | null;
  covered: number;
  midway: boolean;
  /** The page moved on its own scroll, not after a button. */
  scrolled: boolean;
};
type Moment = {
  spot: Spot;
  /** The stop whose words are up or on their way in. -1 between stops. */
  due: number;
  /** No words need protecting, so the court has the whole screen. */
  clear: boolean;
  /** How much is left of the words that are going. */
  others: number;
  /** Nothing fades: for less motion, and on the first frame. */
  instant: boolean;
  /** The page has just jumped here. */
  landed: boolean;
  goal: number;
  dt: number;
  /** How far a fade gets in this frame. */
  step: number;
};

/** How far past the words the plain blue behind them reaches at rest, in hundredths of the window's width. */
function atRest(at: number) {
  // A phone on its side has the circle right behind the first words. The later scenes stand close to theirs.
  if (at === 0) return window.matchMedia('(max-height: 33.75rem)').matches ? 0 : -5;
  return window.matchMedia('(max-width: 47.5rem), (max-height: 33.75rem)').matches ? -8 : -5;
}

/** Draws the court and fades the words as the page scrolls, until the function it returns is called. */
export function runCourt(
  court: Court,
  { root, canvas, bar, chapters, caption }: Page,
  asked: Asked,
  sport: RefObject<string>,
  reduced: boolean,
  show: (showing: Showing) => void,
) {
  const sections = stopsOf(root);
  const words = sections.map((el) => el.querySelector<HTMLElement>('[data-words]')!);
  const footer = root.querySelector('footer')!;

  // On a tall screen the court gets whatever is left between the logo and the words.
  let tops: number[] = [];
  let ceiling = 0;
  /** Where the court fades out on a tall screen between stops: above the caption, clear of the chapters. */
  let below = 0;
  let resized = 0;
  const resize = () => {
    court.resize(canvas.clientWidth, canvas.clientHeight);
    resized++;
    tops = words.map((el) => el.offsetTop);
    ceiling = bar.offsetHeight;
    below = caption.offsetTop + 10;
  };
  const sizes = new ResizeObserver(resize);
  [canvas, bar, ...words].forEach((el) => sizes.observe(el));
  resize();

  const follow = followScroll(sections, court, asked, reduced);
  let kept = keep(sections);
  let heights = '';
  /** How far each stop's words have faded in, and the line shown between stops. */
  const shown = words.map(() => 0);
  let captioned = 0;
  /** Where the floor ends above the words on a tall screen. */
  let edge = 0;
  /** How solid the plain blue behind the words is on a wide one. */
  let veil = 1;
  let first = true;
  let last = performance.now();
  let frame = 0;
  let drawn = '';
  let same = 0;

  /** A window that changes height changes how far everything is down the page, so go back to where it was. */
  function stayPut() {
    const now = sections.map((el) => el.offsetHeight).join();
    if (now !== heights && heights) window.scrollTo({ top: topOf(sections, kept), behavior: 'instant' });
    heights = now;
    kept = keep(sections);
  }

  /** Moves the edges of the plain blue behind the words. Returns the part of a tall screen left for the court. */
  function moveBlue({ spot, due, clear, others, instant, dt, step }: Moment): Room {
    // Between stops the court takes the whole screen, once the words are out of its way.
    let floor = tops[due];
    if (clear) floor = others > 0.4 ? edge : below;
    edge = instant ? floor : lerp(edge, floor, 1 - Math.exp(-dt * 11));
    // The floor's edge is wide and soft while it moves, and crisp above words at rest.
    const gap = clamp((edge - ceiling) * 0.12, 8, 24);
    const soft = lerp(Math.min(22, gap + 2), 150, clear ? 1 : clamp(Math.abs(edge - tops[due]) / 200));
    // The sidelines only show between stops, so that is when the plain blue behind the words reaches past them.
    // Later scenes arrive closer to the words than the first, so there it steps back sooner.
    const [near1, near2] = spot.at > 0 ? [0.6, 0.76] : [0.85, 1];
    // It only grows once the words are going, or it would cut into the court they are describing.
    const [far1, far2] = spot.at > 0 ? [0.1, 0.2] : [0, 0.1];
    const least = lerp(atRest(spot.at), atRest(spot.at + 1), span(spot.leg, near1, near2));
    const reach = lerp(least, 3, span(spot.leg, far1, far2) * (1 - span(spot.leg, near1, near2)));
    // With no words up there is nothing to protect, so the court runs the full width.
    veil = clamp(veil + (!clear || others > 0.3 ? step : -step));

    root.style.setProperty('--edge', `${edge.toFixed(1)}px`);
    root.style.setProperty('--soft', `${soft.toFixed(0)}px`);
    root.style.setProperty('--reach', `${reach.toFixed(2)}vw`);
    root.style.setProperty('--veil', ease(veil).toFixed(3));

    // An open keyboard pushes the page up, so the court moves into what is still on screen.
    return { top: Math.max(ceiling, (window.visualViewport?.offsetTop ?? 0) + 8), bottom: edge - gap };
  }

  function drawCourt(spot: Spot, place: number, time: number, dt: number, room: Room) {
    const shot = [place, room.top.toFixed(1), room.bottom.toFixed(1), resized, sport.current].join();
    // With nothing moving there is nothing to draw, which spares a phone's battery.
    same = shot === drawn ? same + dt : 0;
    if (reduced ? same === 0 : same < 1 || court.awake()) court.render(spot, time / 1000, dt, reduced, room);
    drawn = shot;
  }

  function fadeWords({ spot, due, others, instant, landed, goal, step }: Moment) {
    const portrait = window.innerHeight >= window.innerWidth;
    words.forEach((el, i) => {
      // New words wait for the old ones to go and, on a tall screen, for the floor to be back under them.
      // After a long jump they also wait for the ball to land and the scene to be whole.
      const ready =
        instant ||
        // Whoever got here with Tab has to see where they are at once.
        el.contains(document.activeElement) ||
        (court.flown() > 0.9 && others < 0.05 && (portrait ? Math.abs(edge - tops[i]) < 60 : veil > 0.7));
      if (i !== due) shown[i] = landed ? 0 : clamp(shown[i] - step);
      else if (ready || shown[i] > 0) shown[i] = clamp(shown[i] + step);
      const seen = ease(shown[i]);
      el.style.opacity = seen.toFixed(3);
      const gone = seen < 0.1;
      // A control that has faded out must not go on taking keys. The next Tab carries on from what is showing.
      if (gone && i !== due && !el.hasAttribute('data-gone') && el.contains(document.activeElement)) {
        const bound = Math.floor(goal / 2);
        const next = i <= spot.at ? Math.max(bound, i + 1) : Math.min(bound, i - 1);
        sections[clamp(next, 0, sections.length - 1)].focus({ preventScroll: true });
      }
      el.toggleAttribute('data-gone', gone);
      el.toggleAttribute('data-faint', seen < 0.85);
    });
    captioned = clamp(captioned + (due < 0 && Math.max(...shown) < 0.05 ? step : -step));
    caption.style.opacity = ease(captioned).toFixed(3);
  }

  /** Focus left on something that is no longer there goes to the stop on show, so the next Tab starts from it. */
  function moveFocus(stop: number, game: number) {
    // Waiting on a whole stop, not on a control in it, it moves along with the page.
    const waiting = sections.findIndex((el) => el === document.activeElement);
    // The name form only exists for the visitor's own sport.
    const naming = game !== OWN && root.querySelector('form')?.contains(document.activeElement);
    if ((waiting >= 0 && waiting !== stop) || naming) sections[stop].focus({ preventScroll: true });
  }

  /** The footer slides over the last button, or the link to copy by hand, before the page has left it. */
  function coverLastWords(end: number) {
    const final = words[words.length - 1];
    const under = end < final.getBoundingClientRect().bottom;
    if (under && !final.hasAttribute('data-covered') && final.contains(document.activeElement)) {
      footer.focus({ preventScroll: true });
    }
    final.toggleAttribute('data-covered', under);
  }

  const draw = (time: number) => {
    frame = requestAnimationFrame(draw);
    // The first frame can be stamped before the scene was ready, so time never runs backwards.
    const dt = clamp((time - last) / 1000, 0, 0.05);
    last = time;
    stayPut();
    const { place, goal, back, landed, scrolled } = follow(time, dt);
    const spot = reduced ? pose(fromLine(place)) : fromLine(place);

    // Words stay put and fade between stops. On a tall screen the court needs their space, so they go sooner
    // and wait for the next scene to be there. The first leg starts on an empty court, so its words need not wait as long.
    const ends = spot.at === words.length - 1;
    const arrived = spot.leg > arriveAt(spot.at);
    let due = arrived ? spot.at + 1 : -1;
    if (ends || spot.leg < LEAVE) due = spot.at;
    const instant = reduced || first;
    first = false;
    // Until a jump is nearly over there are no words to protect, so the court has the whole screen.
    const flying = !instant && court.flown() < 0.7 && !words[spot.at].contains(document.activeElement);
    const moment = {
      spot,
      due,
      clear: due < 0 || flying,
      others: Math.max(...shown.map((v, i) => (i === due ? 0 : v))),
      instant,
      landed,
      goal,
      dt,
      step: instant ? 1 : dt / FADE,
    };
    drawCourt(spot, place, time, dt, moveBlue(moment));
    fadeWords(moment);

    // Each stop's words match its court from the moment they fade in, whichever way the page is moving.
    const through = (at: number) => {
      if (spot.at === at) return spot.u;
      return spot.at < at ? 0 : 1;
    };
    const stop = !ends && arrived ? spot.at + 1 : spot.at;
    const game = gameAt(through(2)).index;
    moveFocus(stop, game);
    const end = footer.getBoundingClientRect().top;
    coverLastWords(end);
    show({
      stop,
      beat: reduced ? BEATS.length - 1 : beatAt(through(1)),
      game,
      scored: hasScored(through(2)),
      chase: FINAL_BEATS.findLastIndex((b) => through(3) >= b),
      between: spot.leg > 0 ? { at: spot.at, back } : null,
      covered: coveredBy(end, topOfLogo(bar), chapters.getBoundingClientRect().top),
      midway: words[0].hasAttribute('data-gone') && end > window.innerHeight * 0.7,
      scrolled,
    });
  };
  // From here on the words are pinned over each other, and the first frame hides all but one.
  root.dataset.live = '';
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    delete root.dataset.live;
    words.forEach((el) => {
      el.style.removeProperty('opacity');
      ['data-gone', 'data-faint', 'data-covered'].forEach((name) => el.removeAttribute(name));
    });
    sizes.disconnect();
  };
}
