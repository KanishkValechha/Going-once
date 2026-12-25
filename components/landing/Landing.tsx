'use client';

import { useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ArrowDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Logo, Watermark } from '@/components/brand/Logo';
import {
  BEATS,
  BIDS,
  BID_STEPS,
  GAMES,
  FINAL_BEATS,
  FINAL_STEPS,
  beatAt,
  gameAt,
  hasScored,
  pose,
  restingBid,
  restingFinal,
  restingU,
  type Game,
  type Spot,
} from '@/components/landing/story';
import { TEAMS, clamp, ease, lerp, money, span, siteCode, useMedia, useReducedMotion } from '@/components/landing/kit';
import { Share } from '@/components/landing/Share';
import { HeaderWayIn, WayIn } from '@/components/landing/WayIn';
import type { WayInState } from '@/components/landing/useWayIn';
import s from './Landing.module.css';

type Side = { team: string; score: [string, string] };
/** Pairs are before and after the ball on the court scores. `ahead` is who leads: 0 for home, 1 for away. */
type BuiltIn = {
  name: string;
  how: string;
  home: Side;
  away: Side;
  note: [string, string];
  ahead?: [0 | 1 | null, 0 | 1];
  /** The same in one short line, for a phone on its side. */
  brief: string;
  /** Cricket marks the side batting instead, because the lower score isn't losing yet. */
  batting?: boolean;
};
const BUILT_IN: Record<Exclude<Game, 'custom'>, BuiltIn> = {
  cricket: {
    name: 'Cricket',
    how: 'Tap in each ball. The overs, wickets and run chase add up for you.',
    brief: 'Tap in each ball. We add it up.',
    home: { team: 'Strikers', score: ['71/3', '71/4'] },
    away: { team: 'Royals', score: ['96', '96'] },
    note: ['Strikers need 26 to win', 'Wicket! Strikers still need 26'],
    batting: true,
  },
  football: {
    name: 'Football',
    how: 'Tap in the goals. If a knockout ends level, pick who won on penalties.',
    brief: 'Level knockout? Pick who won on penalties.',
    home: { team: 'Strikers', score: ['1', '2'] },
    away: { team: 'Royals', score: ['1', '1'] },
    note: ['All square', 'Goal for Strikers'],
    ahead: [null, 0],
  },
  basketball: {
    name: 'Basketball',
    how: 'Add one, two or three points in a tap. Save the result and the table updates.',
    brief: 'One, two or three points at a time.',
    home: { team: 'Hawks', score: ['54', '56'] },
    away: { team: 'Strikers', score: ['55', '55'] },
    note: ['Hawks trail by one', 'Two points. Hawks lead'],
    ahead: [1, 0],
  },
};

const nameOf = (index: number) => {
  const name = GAMES[index];
  return name === 'custom' ? 'your own' : BUILT_IN[name].name;
};

/** Nothing has been played with a button yet. */
const NONE = { at: 0, step: 0 };
/** The stops after the first screen, in page order. The page follows one tournament through one weekend. */
const STOPS = ['Auction', 'Matches', 'Final', 'Live link'];
/** Shown between stops, while no words are up: on the way down, then on the way back. */
const WAY = [
  ['Friday, the auction', 'Saturday, we draw the matches', 'Sunday, the final', 'All weekend, the live link'],
  ['Back to the start', 'Back to Friday', 'Back to Saturday', 'Back to Sunday'],
];
/** Seconds words take to fade. It runs on a clock, so wherever the page stops they are never left half there. */
const FADE = 0.2;
/** Too small to hold a scene and its words at once, as a phone-size page is at high zoom. It gets the plain page. */
const CRAMPED = '(max-width: 22.4375rem) and (max-height: 23.6875rem), (max-height: 19.9375rem)';
const OWN = GAMES.length - 1;
/** How far through a sport its score is in and everything rests. */
const SCORED = 0.76;
/** How far past the words the plain blue behind them reaches at rest, in hundredths of the window's width. */
function atRest(at: number) {
  // A phone on its side has the circle right behind the first words. The later scenes stand close to theirs.
  if (at === 0) return window.matchMedia('(max-height: 33.75rem)').matches ? 0 : -5;
  return window.matchMedia('(max-width: 47.5rem), (max-height: 33.75rem)').matches ? -8 : -5;
}
/** The way from one stop to the next, in screens of scroll. */
const LEG = 0.6;
/** How far into the way to the next stop the words go. */
const LEAVE = 0.1;
/** How far down the way to a stop its words come up, and how far through the last stop its code is ready to scan. */
const arriveAt = (at: number) => (at > 0 ? 0.68 : 0.72);
const CODE = 0.24;

const CALLS = BIDS.map(({ team, bid }, i) => {
  const { short } = TEAMS[team];
  return [`${short} open at`, `${short} go to`, `${short} jump in at`][i] + ` ${money(bid)}`;
});
const WINNER = BIDS[BIDS.length - 1];
CALLS.push(
  `${money(WINNER.bid)}, going once`,
  `${money(WINNER.bid)}, going twice`,
  `Priya goes to ${TEAMS[WINNER.team].name} for ${money(WINNER.bid)} points`,
);

const CHASE = ['Royals need 10 from 4 balls', 'Four! Royals need 6 from 3', 'Six! Royals win the final'];
/** The same three moments for someone who can't see the phone and the big screen. */
const SCORES = [
  'Royals 88 for 5 after 9.2 overs, chasing 97.',
  'Royals 92 for 5 after 9.3 overs, chasing 97.',
  'Royals 98 for 5, Hawks 97. Royals win by 5 wickets.',
];

/** How much of a section plays its stop, in pixels. The rest is the way to the next one: `data-leg`, in screens. */
const dwellOf = (el: HTMLElement) => el.offsetHeight - window.innerHeight * Number(el.dataset.leg ?? 1);

/** Reads the scroll position as a stop on the court, and how far through it we are. */
function readSpot(sections: HTMLElement[]): Spot {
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

/** Half covered, a link can no longer be read, so that is when it stops working. */
const middleOf = (el: HTMLElement) => {
  const { top, height } = el.getBoundingClientRect();
  return top + height / 2;
};

const toLine = ({ at, u, leg }: Spot) => (leg > 0 ? at * 2 + 1 + leg : at * 2 + u);
function fromLine(n: number): Spot {
  const at = Math.floor(n / 2);
  const rest = n - at * 2;
  return rest <= 1 ? { at, u: rest, leg: 0 } : { at, u: 1, leg: rest - 1 };
}

/** Where a page that stops here should come to rest, if the scene is only half there: 2 for each stop, plus `u`. */
function restOn(at: number, u: number, leg: number): number | null {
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
function keep(sections: HTMLElement[]) {
  const vh = window.innerHeight;
  const at = Math.max(
    0,
    sections.findLastIndex((el) => el.getBoundingClientRect().top <= 0),
  );
  const { top } = sections[at].getBoundingClientRect();
  const dwell = dwellOf(sections[at]);
  return { at, u: dwell > 0 ? clamp(-top / dwell) : 0, past: Math.max(0, -top - dwell) / vh };
}
function topOf(sections: HTMLElement[], { at, u, past }: ReturnType<typeof keep>) {
  const vh = window.innerHeight;
  const { top } = sections[at].getBoundingClientRect();
  return Math.round(window.scrollY + top + Math.max(0, dwellOf(sections[at])) * u + past * vh);
}

type Scene = ReturnType<(typeof import('@/components/landing/scene'))['createScene']>;

/** Beside the first step of the auction and the final, which only play as the page scrolls. Gone after that. */
const More = () => (
  <span className={s.more} aria-hidden>
    Keep scrolling <ArrowDown />
  </span>
);

/** The home page: one court from top to bottom, and a ball that follows the scroll down it. */
export function Landing({ visitor }: { visitor: WayInState }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const chapters = useRef<HTMLElement>(null);
  const matches = useRef<HTMLElement>(null);
  const scene = useRef<Scene | null>(null);
  const painted = useRef('');
  /** Seconds the ball should take over a jump the page has just made. */
  const jumped = useRef(0);
  /** After an arrow the page lands where it will stay, and the ball plays the last bit of that stop to catch up. */
  const trail = useRef<{ by: number; from: number; seconds: number } | null>(null);
  const reduced = useReducedMotion();
  const [called, setBeat] = useState(0);
  const [game, setGame] = useState(0);
  const [hit, setScored] = useState(false);
  const [sport, setSport] = useState('');
  const [chased, setChase] = useState(0);
  const [stop, setStop] = useState(0);
  const caption = useRef<HTMLParagraphElement>(null);
  const [way, setWay] = useState(WAY[0][0]);
  /** The step last played from the keyboard, so it is read out, and only it. */
  const [played, setPlayed] = useState(NONE);
  const [midway, setMidway] = useState(false);
  /** The footer slides over the chapters first, then over the top bar. What is covered can't take focus. */
  const [covered, setCovered] = useState(0);
  /** No WebGL, or something didn't load: a plain page, with nothing to scroll through. */
  const [broken, setBroken] = useState(false);
  const cramped = useMedia(CRAMPED);
  const flat = broken || cramped;
  const wasCramped = useRef(false);
  const beat = flat ? BEATS.length - 1 : called;
  const scored = flat || hit;
  const chase = flat ? CHASE.length - 1 : chased;
  const [said, setSaid] = useState({ key: '', text: '' });
  /** The last sport read out in full. Its next score is read out on its own. */
  const told = useRef(-1);
  const pressed = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const wantsInput = useRef(false);

  useEffect(() => {
    const node = root.current;
    const surface = canvas.current;
    if (!node || !surface || cramped) return;
    const sections = [...node.querySelectorAll<HTMLElement>('[data-stop]')];
    const words = sections.map((el) => el.querySelector<HTMLElement>('[data-words]')!);
    const ending = node.querySelector<HTMLElement>('footer')!;
    let stopped = false;
    let clean = () => {};

    async function start(target: HTMLCanvasElement) {
      const style = getComputedStyle(node!);
      const family = style.getPropertyValue('--font-anybody').trim() || 'sans-serif';
      const body = style.getPropertyValue('--font-body').trim() || 'sans-serif';
      // Each list ends with a stand-in Next makes from Arial. Most phones running Android have no Arial, and loading
      // a face that isn't there fails, so only wait for the real font, which comes first.
      const load = (font: string, list: string) => document.fonts.load(`${font} 40px ${list.split(',')[0]}`);
      const [{ createScene }] = await Promise.all([
        import('@/components/landing/scene'),
        load('900', family),
        load('900 condensed', family),
        ...[500, 800, 900].map((weight) => load(`${weight}`, body)),
      ]);
      if (stopped) return;
      const court = createScene(target, { display: family, body }, siteCode());
      court.setSport(painted.current);
      target.dataset.ready = '';
      scene.current = court;
      // On a tall screen the court gets whatever is left between the logo and the words.
      let tops: number[] = [];
      let ceiling = 0;
      let stamp = 0;
      /** Where the court fades out on a tall screen between stops: above the caption, clear of the chapters. */
      let below = 0;
      const resize = () => {
        court.resize(target.clientWidth, target.clientHeight);
        stamp++;
        tops = words.map((el) => el.offsetTop);
        ceiling = bar.current!.offsetHeight;
        below = caption.current!.offsetTop + 10;
      };
      const sizes = new ResizeObserver(resize);
      [target, bar.current!, ...words].forEach((el) => sizes.observe(el));
      resize();
      let place = toLine(readSpot(sections));
      let before = place;
      let back = 0;
      let idle = 0;
      let held: number | null = null;
      let edge = tops[fromLine(place).at];
      /** How far each stop's words have faded in, and the line shown between stops. */
      const shown = words.map(() => 0);
      let between = 0;
      let veil = 1;
      let first = true;
      let last = performance.now();
      let frame = 0;
      let drawn = '';
      let same = 0;
      let tall = '';
      let kept = keep(sections);
      const draw = (time: number) => {
        frame = requestAnimationFrame(draw);
        // The first frame can be stamped before the scene was ready, so time never runs backwards.
        const dt = clamp((time - last) / 1000, 0, 0.05);
        last = time;
        // A window that changes height changes how far everything is down the page, so go back to where it was.
        const heights = sections.map((el) => el.offsetHeight).join();
        if (heights !== tall) {
          if (tall) window.scrollTo({ top: topOf(sections, kept), behavior: 'instant' });
          tall = heights;
        }
        kept = keep(sections);
        let goal = toLine(readSpot(sections));
        const moved = Math.abs(goal - before) > 0.001;
        if (moved) back = +(goal < before);
        before = goal;
        // Stopping while a court or the code is half drawn lets it finish, and it stays finished if the page goes on.
        idle = moved ? 0 : idle + dt;
        const { at: near, u: along, leg: off } = fromLine(goal);
        const rest = trail.current ? null : restOn(near, along, off);
        if (rest === null) held = null;
        else if (idle > 0.15) held = rest;
        else if (held !== null && (back ? held > goal : held < goal)) held = null;
        if (held !== null) goal = held;
        if (trail.current) {
          const { by, from: began, seconds } = trail.current;
          const caught = ease((time - began) / 1000 / seconds);
          // Scrolled to either end in the meantime, there is no court left to catch up on.
          if (caught < 1) goal = clamp(goal - by * (1 - caught), 0, sections.length * 2 - 1);
          else trail.current = null;
        }
        place = reduced || Math.abs(goal - place) > 2.5 ? goal : place + (goal - place) * (1 - Math.exp(-dt * 9));
        if (Math.abs(goal - place) < 0.0004) place = goal;
        const landed = jumped.current > 0;
        if (landed) {
          place = goal;
          if (!reduced) court.fly(jumped.current);
          jumped.current = 0;
        }
        const spot = reduced ? pose(fromLine(place)) : fromLine(place);
        // Words stay put and fade between stops. On a tall screen the court needs their space, so they go sooner
        // and wait for the next scene to be there. The first leg starts on an empty court, so its words need not wait as long.
        const portrait = window.innerHeight >= window.innerWidth;
        const arrive = arriveAt(spot.at);
        const ends = spot.at === words.length - 1;
        const due = ends || spot.leg < LEAVE ? spot.at : spot.leg > arrive ? spot.at + 1 : -1;
        const instant = reduced || first;
        // Until a jump is nearly over there are no words to protect, so the court has the whole screen.
        const flying = !instant && court.flown() < 0.7 && !words[spot.at].contains(document.activeElement);
        const clear = due < 0 || flying;
        const step = instant ? 1 : dt / FADE;
        const others = Math.max(...shown.map((v, i) => (i === due ? 0 : v)));
        // Between stops the court takes the whole screen, once the words are out of its way.
        const floor = !clear ? tops[due] : others > 0.4 ? edge : below;
        edge = instant ? floor : lerp(edge, floor, 1 - Math.exp(-dt * 11));
        node!.style.setProperty('--edge', `${edge.toFixed(1)}px`);
        // The floor's edge is wide and soft while it moves, and crisp above words at rest.
        const gap = clamp((edge - ceiling) * 0.12, 8, 24);
        const soft = lerp(Math.min(22, gap + 2), 150, clear ? 1 : clamp(Math.abs(edge - tops[due]) / 200));
        node!.style.setProperty('--soft', `${soft.toFixed(0)}px`);
        // The sidelines only show between stops, so that is when the plain blue behind the words reaches past them.
        // Later scenes arrive closer to the words than the first, so there it steps back sooner.
        const [near1, near2] = spot.at > 0 ? [0.6, 0.76] : [0.85, 1];
        // It only grows once the words are going, or it would cut into the court they are describing.
        const [far1, far2] = spot.at > 0 ? [0.1, 0.2] : [0, 0.1];
        const least = lerp(atRest(spot.at), atRest(spot.at + 1), span(spot.leg, near1, near2));
        const reach = lerp(least, 3, span(spot.leg, far1, far2) * (1 - span(spot.leg, near1, near2)));
        node!.style.setProperty('--reach', `${reach.toFixed(2)}vw`);
        // With no words up there is nothing to protect, so the court runs the full width.
        veil = clamp(veil + (!clear || others > 0.3 ? step : -step));
        node!.style.setProperty('--veil', ease(veil).toFixed(3));
        // An open keyboard pushes the page up, so the court moves into what is still on screen.
        const room = {
          top: Math.max(ceiling, (window.visualViewport?.offsetTop ?? 0) + 8),
          bottom: edge - gap,
        };
        const shot = [place, room.top.toFixed(1), room.bottom.toFixed(1), stamp, painted.current].join();
        // With nothing moving there is nothing to draw, which spares a phone's battery.
        same = shot === drawn ? same + dt : 0;
        if (reduced ? same === 0 : same < 1 || court.awake()) court.render(spot, time / 1000, dt, reduced, room);
        drawn = shot;
        let heroGone = false;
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
          if (i === 0) heroGone = gone;
        });
        first = false;
        between = clamp(between + (due < 0 && Math.max(...shown) < 0.05 ? step : -step));
        caption.current!.style.opacity = ease(between).toFixed(3);
        if (spot.leg > 0) setWay(WAY[back][spot.at]);
        const showing = !ends && spot.leg > arrive ? spot.at + 1 : spot.at;
        setStop(showing);
        // What a button played is old news once the page is scrolled or shows another stop.
        const scrolled = moved && !trail.current;
        setPlayed((was) => (was !== NONE && (scrolled || was.at !== showing) ? NONE : was));
        // Focus waiting on a whole stop, not on a control in it, moves along so the next Tab starts from what is showing.
        const waiting = sections.findIndex((el) => el === document.activeElement);
        if (waiting >= 0 && waiting !== showing && !jumped.current) sections[showing].focus({ preventScroll: true });
        // Each stop's words match its court from the moment they fade in, whichever way the page is moving.
        const through = (at: number) => (spot.at < at ? 0 : spot.at > at ? 1 : spot.u);
        setBeat(reduced ? BEATS.length - 1 : spot.at < 1 ? 0 : beatAt(through(1)));
        const playing = gameAt(through(2)).index;
        // The name form only exists for the visitor's own sport. Typing in it, then leaving, hands focus to what is showing.
        if (playing !== OWN && input.current?.form?.contains(document.activeElement)) {
          sections[showing].focus({ preventScroll: true });
        }
        setGame(playing);
        setScored(hasScored(through(2)));
        setChase(FINAL_BEATS.findLastIndex((b) => through(3) >= b));
        const end = ending.getBoundingClientRect().top;
        // The footer slides over the last button, or the link to copy by hand, before the page has left it.
        const final = words[words.length - 1];
        const under = end < final.getBoundingClientRect().bottom;
        if (under && !final.hasAttribute('data-covered') && final.contains(document.activeElement)) {
          ending.focus({ preventScroll: true });
        }
        final.toggleAttribute('data-covered', under);
        setCovered(end < ceiling ? 2 : end < middleOf(chapters.current!) ? 1 : 0);
        setMidway(heroGone && end > window.innerHeight * 0.7);
      };
      // From here on the words are pinned over each other, and the first frame hides all but one.
      node!.dataset.live = '';
      frame = requestAnimationFrame(draw);
      clean = () => {
        cancelAnimationFrame(frame);
        delete node!.dataset.live;
        words.forEach((el) => {
          el.style.removeProperty('opacity');
          ['data-gone', 'data-faint', 'data-covered'].forEach((name) => el.removeAttribute(name));
        });
        sizes.disconnect();
        scene.current = null;
        court.dispose();
      };
    }
    // A font or the scene that won't load is no different from having no WebGL.
    start(surface).catch(() => {
      if (!stopped) setBroken(true);
    });
    return () => {
      stopped = true;
      clean();
    };
  }, [reduced, cramped]);

  // Going to the plain page or back changes every height, so stay at the same stop.
  useEffect(() => {
    if (wasCramped.current === cramped) return;
    wasCramped.current = cramped;
    const el = root.current!.querySelectorAll<HTMLElement>('[data-stop]')[stop];
    const top = stop > 0 ? window.scrollY + el.getBoundingClientRect().top + 2 : 0;
    const played = cramped || el !== matches.current ? 0 : (game + SCORED) / GAMES.length;
    window.scrollTo({ top: top + dwellOf(el) * played, behavior: 'instant' });
  }, [cramped, stop, game]);

  // Without the court there is no drawing loop, so the top bar follows the scroll from here.
  useEffect(() => {
    if (!flat) return;
    const sections = [...root.current!.querySelectorAll<HTMLElement>('[data-stop]')];
    const ending = root.current!.querySelector('footer')!;
    const follow = () => {
      // The window has just grown: the court is about to take over, from the stop it was on.
      if (cramped && !window.matchMedia(CRAMPED).matches) return;
      const vh = window.innerHeight;
      const end = ending.getBoundingClientRect().top;
      const at = sections.findLastIndex((el) => el.getBoundingClientRect().top < bar.current!.offsetHeight + 12);
      setStop(Math.max(0, at));
      setCovered(end < bar.current!.offsetHeight ? 2 : end < middleOf(chapters.current!) ? 1 : 0);
      setMidway(at > 0 && end > vh * 0.7);
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [flat, cramped]);

  useEffect(() => {
    if (game !== OWN || !wantsInput.current) return;
    wantsInput.current = false;
    input.current?.focus({ preventScroll: true });
  }, [game]);

  // Reads out the sport on screen and its score, once the page has settled on them.
  const typed = sport.trim();
  const key = `${game}.${game === OWN ? typed : +scored}`;
  const listening = stop === 2 || flat;
  useEffect(() => {
    if (!listening) return;
    const wait = window.setTimeout(() => {
      if (flat && !pressed.current) return;
      const name = GAMES[game];
      let text = typed
        ? `${typed} ${flat ? 'can be scored' : 'is on the court,'} in points or sets`
        : 'Your own sport, in points or sets';
      if (name !== 'custom') {
        const { home, away, note, batting } = BUILT_IN[name];
        // A cricket score is said the way a scorer says it: 71 for 4.
        const [ours, theirs] = [home, away].map((side) => `${side.team} ${side.score[+scored].replace('/', ' for ')}`);
        const score = `${ours}${batting ? ', batting' : ''}, ${theirs}`;
        text = `${told.current === game ? '' : `${BUILT_IN[name].name}. `}${score}. ${note[+scored]}`;
      }
      told.current = game;
      setSaid({ key, text });
    }, 700);
    return () => window.clearTimeout(wait);
  }, [key, game, scored, typed, listening, flat]);

  /** Moves the page at once and lets the ball fly there, so nothing in between flashes past. */
  function jump(top: number, seconds: number) {
    trail.current = null;
    if (Math.abs(top - window.scrollY) < 2) return false;
    jumped.current = seconds;
    // On the plain page the top bar has a floor of its own, so land below it.
    if (flat && top > 0 && getComputedStyle(bar.current!).position === 'fixed') top -= bar.current!.offsetHeight;
    window.scrollTo({ top, behavior: 'instant' });
    return true;
  }
  const startOf = (el: HTMLElement) => window.scrollY + el.getBoundingClientRect().top;
  /** Where a stop is at rest. The code needs a moment of scroll to settle. */
  function restOf(el: HTMLElement) {
    const at = [...root.current!.querySelectorAll('[data-stop]')].indexOf(el);
    if (at === 0) return 0;
    const u = flat || reduced ? 0 : at === 3 ? FINAL_STEPS[0] : at === STOPS.length ? CODE : 0;
    return startOf(el) + Math.max(2, dwellOf(el) * u);
  }
  function goTo(index: number) {
    const all = root.current!.querySelectorAll<HTMLElement>('[data-stop]');
    if (all[index] === matches.current && !flat) showGame(0, 0.9);
    else jump(restOf(all[index]), 0.8 + 0.06 * Math.abs(index - stop));
    // The next Tab carries on from here, not from the link that was pressed.
    all[index].focus({ preventScroll: true });
  }
  /** Tabbing into words that are still fading in, or are under the footer, brings their stop to rest. */
  function settle(e: FocusEvent) {
    const words = e.target.closest<HTMLElement>('[data-words]');
    if (flat || !words) return;
    if (!words.hasAttribute('data-covered') && Number(words.style.opacity || 1) > 0.98) return;
    const el = words.closest<HTMLElement>('[data-stop]')!;
    if (el === matches.current) return showGame(game, 0.5);
    jump(restOf(el), 0.5);
  }
  /** The sport the page is at, which is ahead of the one on show while the ball is on its way there. */
  function askedGame() {
    if (flat) return game;
    const el = matches.current!;
    const u = clamp(-el.getBoundingClientRect().top / dwellOf(el));
    return gameAt(u).index;
  }
  function showGame(index: number, seconds = 0.6) {
    if (index < 0 || index > OWN) return;
    pressed.current = true;
    if (flat) return setGame(index);
    const el = matches.current!;
    const each = dwellOf(el) / GAMES.length;
    const top = startOf(el) + each * index;
    // One move of the page. The court is drawn as the ball lands, then the ball goes on to score.
    if (!jump(top + each * SCORED, seconds) || index === OWN || reduced) return;
    trail.current = { by: (SCORED - 0.27) / GAMES.length, from: performance.now() + seconds * 1000 + 50, seconds: 1 };
  }
  /** Plays the next bid or result, for anyone who isn't scrolling. After the last one it starts again. */
  function playNext(at: number, beats: number[], steps: number[], resting: (u: number) => number) {
    const el = root.current!.querySelectorAll<HTMLElement>('[data-stop]')[at];
    const dwell = dwellOf(el);
    const from = clamp(-el.getBoundingClientRect().top / dwell);
    // The page is already at the step pressed last, even while the ball is on its way there, so quick presses all count.
    // At rest the scene may already have gone on to the bid it was in the middle of, so count from what is showing.
    const next = (beats.findLastIndex((b) => resting(from) >= b) + 1) % beats.length;
    const left = trail.current;
    const behind = left ? left.by * (1 - ease((performance.now() - left.from) / 1000 / left.seconds)) : 0;
    const to = steps[next];
    window.scrollTo({ top: startOf(el) + dwell * to, behavior: 'instant' });
    trail.current = { by: to - from + behind, from: performance.now(), seconds: next ? 0.7 : 0.9 };
    setPlayed({ at, step: next });
  }
  function showOwn(e: MouseEvent) {
    // On a phone the keyboard would cover the court, so typing waits for a tap.
    wantsInput.current = e.detail === 0 || window.matchMedia('(hover: hover)').matches;
    showGame(OWN);
  }
  function nameSport(name: string) {
    setSport(name);
    painted.current = name.trim();
    scene.current?.setSport(painted.current);
    if (!reduced) scene.current?.kick();
  }

  /** Nothing plays out step by step, so there are no steps to count. */
  const still = flat || reduced;
  const now = GAMES[game];
  const match = now === 'custom' ? null : BUILT_IN[now];

  return (
    <div ref={root} className={s.page} data-flat={flat || undefined} onFocus={settle}>
      <button
        type="button"
        className={s.skip}
        onClick={() =>
          root
            .current!.querySelectorAll<HTMLElement>('[data-stop], footer')
            [covered > 1 ? STOPS.length + 1 : stop].focus({ preventScroll: true })
        }
      >
        Skip to content
      </button>
      <canvas ref={canvas} className={s.canvas} aria-hidden onPointerDown={() => scene.current?.kick()} />
      <div className={s.fade} aria-hidden />
      <p ref={caption} className={s.way} aria-hidden>
        {way}
      </p>
      {flat && (
        <div className={s.still} aria-hidden>
          <Watermark />
        </div>
      )}
      <header ref={bar} className={s.header} inert={covered > 1}>
        <button type="button" className={s.home} aria-label="Going Once, back to the start" onClick={() => goTo(0)}>
          <span aria-hidden>
            <Logo className={s.logo} />
          </span>
        </button>
        <nav ref={chapters} className={s.nav} aria-label="On this page" inert={covered > 0}>
          {STOPS.map((name, i) => (
            <button key={name} type="button" aria-current={i + 1 === stop || undefined} onClick={() => goTo(i + 1)}>
              {name}
            </button>
          ))}
        </nav>
        <div className={s.corner} data-on={midway || undefined}>
          <HeaderWayIn visitor={visitor} className={s.small} />
        </div>
      </header>
      <main className={s.main}>
        <section data-stop tabIndex={-1} aria-label="Start" className={s.hero}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <h1>
                  <span>Host the</span> <span>whole</span> <span>tournament.</span>
                </h1>
                <p>
                  Auction the players on Friday. Draw and score the matches on Saturday. Crown a champion on Sunday.{' '}
                  <span className={s.extra}>Everyone follows on one live link.</span>
                </p>
                <div className={s.actions}>
                  <WayIn visitor={visitor} className={s.button} noteClassName={s.note} />
                </div>
                <button type="button" className={s.cue} onClick={() => goTo(1)}>
                  <span>{flat ? 'See how it works' : 'Follow the ball'}</span> <ArrowDown aria-hidden />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section data-stop data-leg={LEG} tabIndex={-1} aria-label="Auction" className={s.auction}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <p className={s.tag}>
                  <b>Friday</b> <span>The auction</span>
                </p>
                <h2>
                  <span>Teams bid.</span> <span>You run the room.</span>
                </h2>
                <p className={s.long}>
                  Every team gets the same points to spend. Tap the team that bids, and we make sure they can still fill
                  their squad.
                </p>
                <p className={s.short}>Tap the team that bids. We do the math.</p>
                <p className={s.now}>
                  <span>
                    {beat === 0 && 'Priya Nair is up. '}
                    {CALLS[beat]}
                  </span>{' '}
                  {!still && beat === 0 && <More />}
                </p>
                {!still && (
                  <div className={s.progress} aria-hidden>
                    <i style={{ width: `${((beat + 1) / BEATS.length) * 100}%` }} />
                  </div>
                )}
                {!still && (
                  <button type="button" className={s.next} onClick={() => playNext(1, BEATS, BID_STEPS, restingBid)}>
                    {beat < BEATS.length - 1 ? 'Next call' : 'Play it again'}
                  </button>
                )}
                <p className="sr-only" aria-live="polite">
                  {played.at === 1 && played.step === beat ? CALLS[beat] : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section data-stop data-leg={LEG} tabIndex={-1} ref={matches} className={s.matches} aria-label="Matches">
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                {match ? (
                  <div key={now} className={s.sport}>
                    <p className={s.tag}>
                      {game === 0 ? (
                        <>
                          <b>Saturday</b> <span>Built in</span>
                        </>
                      ) : (
                        'Also built in'
                      )}
                    </p>
                    <h2 data-lift={/^[CV]/.test(match.name) || undefined}>{match.name}</h2>
                    <div className={s.score}>
                      {[match.home, match.away].map(({ team, score }, side) => {
                        const ahead = match.ahead?.[+scored];
                        const changed = scored && score[0] !== score[1];
                        return (
                          <p key={team} data-behind={(ahead != null && ahead !== side) || undefined}>
                            <span>
                              {team}
                              {match.batting && side === 0 && <em>Batting</em>}
                            </span>
                            <b key={score[+scored]} data-new={changed || undefined}>
                              {score[+scored]}
                            </b>
                          </p>
                        );
                      })}
                    </div>
                    <p className={s.now}>{match.note[+scored]}</p>
                    <p className={s.how}>{match.how}</p>
                    <p className={s.brief}>{match.brief}</p>
                  </div>
                ) : (
                  <div key={now} data-own className={s.sport}>
                    <p className={s.tag}>+ Any other sport</p>
                    <h2>
                      <span>If you can score it,</span> <span>you can host it.</span>
                    </h2>
                    <p className={s.how}>
                      Volleyball and kabaddi are built in too. Change the rules of any sport, or bring your own and
                      score it in points or sets.
                    </p>
                    <p className={s.brief}>Points or sets, any squad size.</p>
                    {!broken && (
                      <form
                        className={s.name}
                        onSubmit={(e) => {
                          e.preventDefault();
                          // Done means done: the keyboard goes away and the court is there to see.
                          input.current?.blur();
                          scene.current?.kick();
                        }}
                      >
                        <label htmlFor="your-sport" className="sr-only">
                          What do you play?
                        </label>
                        <div>
                          <input
                            ref={input}
                            id="your-sport"
                            value={sport}
                            onChange={(e) => nameSport(e.target.value)}
                            placeholder="What do you play?"
                            maxLength={24}
                            autoComplete="off"
                            enterKeyHint="done"
                            aria-describedby={flat ? undefined : 'sport-hint'}
                          />
                          {sport.trim() && (
                            <button
                              type="button"
                              aria-label="Clear"
                              onClick={() => {
                                nameSport('');
                                input.current?.focus({ preventScroll: true });
                              }}
                            >
                              <X aria-hidden />
                            </button>
                          )}
                        </div>
                        {!flat && (
                          <p id="sport-hint" className={s.how}>
                            {sport.trim() ? 'On the court now, with your rules' : 'Type it and see it on the court'}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                )}
                <div className={s.picks}>
                  <button
                    type="button"
                    className={s.step}
                    aria-label={game > 0 ? `Previous sport, ${nameOf(game - 1)}` : 'Previous sport'}
                    aria-disabled={game === 0}
                    onClick={() => showGame(askedGame() - 1)}
                  >
                    <ChevronLeft aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={s.step}
                    aria-label={game < OWN ? `Next sport, ${nameOf(game + 1)}` : 'Next sport'}
                    aria-disabled={game === OWN}
                    onClick={() => showGame(askedGame() + 1)}
                  >
                    <ChevronRight aria-hidden />
                  </button>
                  {game < OWN && (
                    <button type="button" className={s.plus} onClick={showOwn}>
                      + <b>Any other sport</b>
                      <b data-tiny>Other</b>
                    </button>
                  )}
                </div>
                <p className="sr-only" aria-live="polite">
                  {listening && said.key === key ? said.text : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section data-stop data-leg={LEG} tabIndex={-1} aria-label="Final" className={s.final}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <p className={s.tag}>
                  <b>Sunday</b> <span>The final</span>
                </p>
                <h2>
                  <span>One phone</span> <span>runs the final.</span>
                </h2>
                <p className={s.long}>
                  Tap the score as it happens. The big screen and every fan’s phone change with it, right up to the
                  winning run.
                </p>
                <p className={s.short}>Tap the score. Every screen changes with it.</p>
                <p className={s.now}>
                  <span>{CHASE[chase]}</span> {!still && chase === 0 && <More />}
                </p>
                <p className="sr-only">Sample match. {SCORES[chase]}</p>
                {!still && (
                  <div className={s.progress} aria-hidden>
                    <i style={{ width: `${((chase + 1) / CHASE.length) * 100}%` }} />
                  </div>
                )}
                {!still && (
                  <button
                    type="button"
                    className={s.next}
                    onClick={() => playNext(3, FINAL_BEATS, FINAL_STEPS, restingFinal)}
                  >
                    {chase < CHASE.length - 1 ? 'Next ball' : 'Play it again'}
                  </button>
                )}
                <p className="sr-only" aria-live="polite">
                  {played.at === 3 && played.step === chase ? CHASE[chase] : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section data-stop tabIndex={-1} aria-label="Live link" className={s.link}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <p className={s.tag}>
                  <b>All weekend</b> <span>Live</span>
                </p>
                <h2>
                  <span>One link for</span> <span>the group chat.</span>
                </h2>
                <p className={s.long}>
                  Send it once. Everyone sees each bid, score and result as it happens, from the stands or from home.
                  No&nbsp;account&nbsp;needed.
                </p>
                <p className={s.short}>Live bids and scores. No account needed.</p>
                <p className={s.now}>
                  <span>Know another organizer? {flat ? 'Send them this page' : 'The code opens this page'}</span>
                  <span data-tiny>Know another organizer?</span>
                </p>
                <Share className={s.share} fieldClassName={s.copy} />
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer tabIndex={-1} aria-label="Get started" className={s.footer}>
        <h2>SOLD?</h2>
        <p className={s.last}>Then host your own tournament.</p>
        <div className={s.actions}>
          <WayIn visitor={visitor} className={s.button} noteClassName={s.note} />
        </div>
        <button type="button" className={s.home} aria-label="Going Once, back to the start" onClick={() => goTo(0)}>
          <span aria-hidden>
            <Logo className={s.logo} />
          </span>
        </button>
        <Watermark className={s.mark} />
      </footer>
    </div>
  );
}
