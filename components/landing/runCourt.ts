import type { RefObject } from 'react';
import { clamp, ease, lerp, span } from '@/components/landing/kit';
import { BEATS, FINAL_BEATS, OWN, beatAt, gameAt, hasScored, pose, type Spot } from '@/components/landing/story';
import type { Blue } from '@/components/landing/court/blue';
import type { Room } from '@/components/landing/court/frame';
import { followScroll, type Asked, type Court } from '@/components/landing/followScroll';
import {
  LEAVE,
  arriveAt,
  coveredBy,
  fromLine,
  keep,
  measure,
  stopsOf,
  topOf,
  topOfLogo,
} from '@/components/landing/scroll';

/** Seconds words take to fade. It runs on a clock, so wherever the page stops they are never left half there. */
const FADE = 0.2;
/** Seconds without a change before the drawing stops. Long enough for everything that eases into place to get there. */
const QUIET = 1;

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
  /** The way the ball is on, or was on last: the upper of the two stops it is between, and whether it is going back up. */
  way: number;
  back: boolean;
  covered: number;
  midway: boolean;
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

/** Lines on the screen to a tenth of a pixel, which is as far as anyone can see them move. */
const roughly = (lines: object | null) => Object.values(lines ?? {}).map((line: number) => Math.round(line * 10));

/** What is where in the window. Reading it makes the browser lay out the page, so not while scrolling. */
function look(words: HTMLElement[], { root, canvas, bar, chapters, caption }: Page) {
  const style = getComputedStyle(root);
  const [first] = words;
  const last = words[words.length - 1];
  const small = window.matchMedia('(max-width: 47.5rem), (max-height: 33.75rem)').matches;
  return {
    window: { w: canvas.clientWidth, h: window.innerHeight },
    canvas: { w: canvas.clientWidth, h: canvas.clientHeight },
    vw: window.innerWidth / 100,
    /** The words are below the court, not beside it. */
    tall: window.innerHeight >= window.innerWidth,
    /** The top of each stop's words. */
    tops: words.map((el) => el.offsetTop),
    lastBottom: last.offsetTop + last.offsetHeight,
    /** Where the words end on a wide screen, and how far past that the blue behind them reaches at rest, in vw. */
    side: first.offsetLeft + first.offsetWidth,
    // A phone on its side has the circle right behind the first words. The later scenes stand close to theirs.
    rest: words.map((_, at) => {
      if (at === 0) return window.matchMedia('(max-height: 33.75rem)').matches ? 0 : -5;
      return small ? -8 : -5;
    }),
    ceiling: bar.offsetHeight,
    logoTop: topOfLogo(bar),
    chaptersTop: chapters.getBoundingClientRect().top,
    /** Where the court fades out on a tall screen between stops: above the caption, clear of the chapters. */
    below: caption.offsetTop + 10,
    /** The blue behind the logo: how far down it is solid, and how soon it is gone after that. */
    lid: parseFloat(style.getPropertyValue('--bar')),
    haze: parseFloat(style.getPropertyValue('--haze')),
  };
}

/**
 * Draws the court and fades the words as the page scrolls, and rests when nothing moves. `stop` ends it, and `wake` is
 * for a change that comes from anything but a scroll.
 */
export function runCourt(
  court: Court,
  page: Page,
  asked: Asked,
  sport: RefObject<string>,
  reduced: boolean,
  show: (showing: Showing) => void,
  /** Called while the page moves on its own scroll, not after a button. */
  onScrolled: () => void,
) {
  const { root, bar, caption } = page;
  const sections = stopsOf(root);
  const words = sections.map((el) => el.querySelector<HTMLElement>('[data-words]')!);
  const footer = root.querySelector('footer')!;

  let layout = measure(root);
  let view = look(words, page);
  /** How many times the window has changed size. */
  let resized = 0;
  let kept = keep(layout, window.scrollY);
  const follow = followScroll(layout, court, asked, reduced);

  /** How far each stop's words have faded in, and the line shown between stops. */
  const shown = words.map(() => 0);
  let captioned = 0;
  /** Where the floor ends above the words on a tall screen. */
  let edge = 0;
  /** How solid the plain blue behind the words is on a wide one. */
  let veil = 1;
  let first = true;
  let last = 0;
  /** The next frame, or 0 while nothing moves. */
  let frame = 0;
  /** Everything the last picture was drawn from. */
  let drawn: unknown[] = [];
  /** Seconds since anything changed. */
  let quiet = 0;
  let way: Pick<Showing, 'way' | 'back'> = { way: 0, back: false };

  /** A window that changes size changes how far everything is down the page, so go back to where it was. */
  function resize() {
    const heights = layout.stops.map((stop) => stop.height).join();
    layout = measure(root);
    view = look(words, page);
    if (layout.stops.map((stop) => stop.height).join() !== heights) {
      window.scrollTo({ top: topOf(layout, kept), behavior: 'instant' });
    }
    resized++;
    court.resize(view.window, view.canvas);
    wake();
  }
  function wake() {
    quiet = 0;
    frame ||= requestAnimationFrame(draw);
  }

  /** Moves the plain blue behind the words. Returns where it is, and the part of a tall screen left for the court. */
  function moveBlue({ spot, due, clear, others, instant, dt, step }: Moment): { blue: Blue; room: Room } {
    const { vw, tall, tops, side, rest, ceiling, below, lid, haze } = view;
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
    const least = lerp(rest[spot.at], rest[spot.at + 1] ?? 0, span(spot.leg, near1, near2));
    const reach = lerp(least, 3, span(spot.leg, far1, far2) * (1 - span(spot.leg, near1, near2)));
    // With no words up there is nothing to protect, so the court runs the full width.
    veil = clamp(veil + (!clear || others > 0.3 ? step : -step));

    const solid = side + reach * vw;
    return {
      blue: {
        top: { solid: lid, gone: lid + haze },
        below: tall ? { solid: edge - 4, gone: edge - soft } : null,
        beside: tall ? null : { solid, gone: solid + 8 * vw, strength: ease(veil) },
      },
      // An open keyboard pushes the page up, so the court moves into what is still on screen.
      room: { top: Math.max(ceiling, (window.visualViewport?.offsetTop ?? 0) + 8), bottom: edge - gap },
    };
  }

  function drawCourt(spot: Spot, place: number, time: number, dt: number, { blue, room }: ReturnType<typeof moveBlue>) {
    const shot: unknown[] = [place, resized, sport.current, ...[room, blue.below, blue.beside].flatMap(roughly)];
    // Still scenes have nothing that eases into place or moves on its own.
    const moved = shot.some((part, i) => part !== drawn[i]);
    if (moved || (!reduced && court.awake())) quiet = 0;
    if (moved || !reduced) court.render(spot, time / 1000, dt, reduced, room, blue);
    drawn = shot;
  }

  function fadeWords({ spot, due, others, instant, landed, goal, step }: Moment) {
    const { tall, tops } = view;
    words.forEach((el, i) => {
      // New words wait for the old ones to go and, on a tall screen, for the floor to be back under them.
      // After a long jump they also wait for the ball to land and the scene to be whole.
      const ready =
        instant ||
        // Whoever got here with Tab has to see where they are at once.
        el.contains(document.activeElement) ||
        (court.flown() > 0.9 && others < 0.05 && (tall ? Math.abs(edge - tops[i]) < 60 : veil > 0.7));
      const was = shown[i];
      if (i !== due) shown[i] = landed ? 0 : clamp(was - step);
      else if (ready || was > 0) shown[i] = clamp(was + step);
      if (shown[i] === was && !instant) return;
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
    const naming = game !== OWN && document.activeElement?.closest('[data-stop] form');
    if ((waiting >= 0 && waiting !== stop) || naming) sections[stop].focus({ preventScroll: true });
  }

  /** The footer slides over the last button, or the link to copy by hand, before the page has left it. */
  function coverLastWords(end: number) {
    const final = words[words.length - 1];
    const under = end < view.lastBottom;
    if (under && !final.hasAttribute('data-covered') && final.contains(document.activeElement)) {
      footer.focus({ preventScroll: true });
    }
    final.toggleAttribute('data-covered', under);
  }

  function draw(time: number) {
    // After a rest the first frame is an ordinary one, however long it was.
    const dt = clamp((time - last) / 1000, 0, 0.05);
    last = time;
    quiet += dt;
    // Read once, before anything is written, so the browser never has to lay out the page twice.
    const y = window.scrollY;
    kept = keep(layout, y);
    const { place, goal, back, landed, scrolled } = follow(layout, y, time, dt);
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
    const end = layout.end - y;
    coverLastWords(end);
    if (spot.leg > 0) way = { way: spot.at, back };
    if (scrolled) onScrolled();
    show({
      stop,
      beat: reduced ? BEATS.length - 1 : beatAt(through(1)),
      game,
      scored: hasScored(through(2)),
      chase: FINAL_BEATS.findLastIndex((b) => through(3) >= b),
      ...way,
      covered: coveredBy(end, view.logoTop, view.chaptersTop),
      midway: words[0].hasAttribute('data-gone') && end > view.window.h * 0.7,
    });
    frame = quiet < QUIET ? requestAnimationFrame(draw) : 0;
  }

  const sizes = new ResizeObserver(resize);
  [...sections, ...words, bar].forEach((el) => sizes.observe(el));
  const listening = new AbortController();
  const { signal } = listening;
  window.addEventListener('resize', resize, { signal });
  window.addEventListener('scroll', wake, { signal, passive: true });
  // The keyboard moves the court, and whoever gets to words with Tab has to see them.
  ['scroll', 'resize'].forEach((name) => window.visualViewport?.addEventListener(name, wake, { signal }));
  root.addEventListener('focusin', wake, { signal });
  court.resize(view.window, view.canvas);
  // From here on the words are pinned over each other, and the first frame hides all but one.
  root.dataset.live = '';
  wake();

  return {
    wake,
    stop() {
      cancelAnimationFrame(frame);
      listening.abort();
      sizes.disconnect();
      delete root.dataset.live;
      words.forEach((el) => {
        el.style.removeProperty('opacity');
        ['data-gone', 'data-faint', 'data-covered'].forEach((name) => el.removeAttribute(name));
      });
    },
  };
}
