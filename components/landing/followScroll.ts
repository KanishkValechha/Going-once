import type { RefObject } from 'react';
import { clamp, ease } from '@/components/landing/kit';
import { fromLine, restOn, spotAt, toLine, type Layout } from '@/components/landing/scroll';
import type { createScene } from '@/components/landing/scene';

export type Court = Awaited<ReturnType<typeof createScene>>;

/** What the buttons ask of the ball. They move the page at once, and the ball follows in its own time. */
export type Asked = {
  /** Seconds the ball should take over a jump the page has just made. */
  jumped: RefObject<number>;
  /** After an arrow the page lands where it will stay, and the ball plays the last bit of that stop to catch up. */
  trail: RefObject<{ by: number; from: number; seconds: number } | null>;
};

/** Takes the ball after the scroll position, a little behind it. Places are numbers like `toLine` gives. */
export function followScroll(layout: Layout, court: Court, { jumped, trail }: Asked, reduced: boolean) {
  const end = layout.stops.length * 2 - 1;
  let place = toLine(spotAt(layout, window.scrollY));
  let before = place;
  let back = false;
  let idle = 0;
  let held: number | null = null;

  /** Stopping while a court or the code is half drawn lets it finish, and it stays finished if the page goes on. */
  function hold(goal: number) {
    const { at, u, leg } = fromLine(goal);
    const rest = trail.current ? null : restOn(at, u, leg);
    if (rest === null) held = null;
    else if (idle > 0.15) held = rest;
    else if (held !== null && (back ? held > goal : held < goal)) held = null;
    return held ?? goal;
  }

  function catchUp(goal: number, time: number) {
    if (!trail.current) return goal;
    const { by, from, seconds } = trail.current;
    const caught = ease((time - from) / 1000 / seconds);
    // Scrolled to either end in the meantime, there is no court left to catch up on.
    if (caught < 1) return clamp(goal - by * (1 - caught), 0, end);
    trail.current = null;
    return goal;
  }

  return (now: Layout, y: number, time: number, dt: number) => {
    const scroll = toLine(spotAt(now, y));
    const moved = Math.abs(scroll - before) > 0.001;
    if (moved) back = scroll < before;
    before = scroll;
    idle = moved ? 0 : idle + dt;
    const goal = catchUp(hold(scroll), time);
    place = reduced || Math.abs(goal - place) > 2.5 ? goal : place + (goal - place) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - place) < 0.0004) place = goal;
    const landed = jumped.current > 0;
    if (landed) {
      place = goal;
      if (!reduced) court.fly(jumped.current);
      jumped.current = 0;
    }
    return { place, goal, back, landed, scrolled: moved && !trail.current };
  };
}
