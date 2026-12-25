'use client';

import { useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ArrowDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Logo, Watermark } from '@/components/brand/Logo';
import {
  BEATS,
  BIDS,
  BID_STEPS,
  GAMES,
  TABLE_BEATS,
  TABLE_STEPS,
  beatAt,
  gameAt,
  hasScored,
  pose,
  restingBid,
  restingTable,
  restingU,
  type Game,
  type Spot,
} from '@/components/landing/scene';
import { TEAMS, clamp, ease, lerp, money, span, siteCode, useMedia, useReducedMotion } from '@/components/landing/kit';
import { Share } from '@/components/landing/Share';
import { HeaderWayIn, WayIn } from '@/components/landing/WayIn';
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
    how: 'Record each delivery in one tap. Overs, wickets and the chase are worked out for you.',
    brief: 'Every ball updates the chase.',
    home: { team: 'Hawks', score: ['71/3', '71/4'] },
    away: { team: 'Royals', score: ['96', '96'] },
    note: ['Priya to bowl. Hawks need 26', 'Bowled by Priya. Still need 26'],
    batting: true,
  },
  football: {
    name: 'Football',
    how: 'Tap to add a goal. A knockout that ends level goes to penalties.',
    brief: 'Tied knockout? Go to penalties.',
    home: { team: 'Strikers', score: ['1', '2'] },
    away: { team: 'Warriors', score: ['1', '1'] },
    note: ['All square', 'Goal for Strikers'],
    ahead: [null, 0],
  },
  basketball: {
    name: 'Basketball',
    how: 'Add one, two or three points in a tap, so the scorer keeps up with the fast break.',
    brief: 'One, two or three points at a time.',
    home: { team: 'Hawks', score: ['54', '56'] },
    away: { team: 'Warriors', score: ['55', '55'] },
    note: ['Hawks trail by one', 'Two points. Hawks lead'],
    ahead: [1, 0],
  },
  volleyball: {
    name: 'Volleyball',
    how: 'Sets to 25 and the last one to 15, unless your court plays it differently.',
    brief: 'Sets to 25, the last one to 15.',
    home: { team: 'Royals', score: ['24', '25'] },
    away: { team: 'Strikers', score: ['22', '22'] },
    note: ['Set point', 'Set to Royals'],
    ahead: [0, 0],
  },
  kabaddi: {
    name: 'Kabaddi',
    how: 'Tap to score each raid. Kabaddi has no ball, so ours sits this\u00a0one\u00a0out.',
    brief: 'One, two or three points a raid.',
    home: { team: 'Warriors', score: ['29', '31'] },
    away: { team: 'Royals', score: ['30', '30'] },
    note: ['Warriors are raiding', 'Two-point raid'],
    ahead: [1, 0],
  },
};
/** Without the court there is no ball to make a joke about. */
const howTo = (name: keyof typeof BUILT_IN, flat: boolean) =>
  BUILT_IN[name][flat && name === 'kabaddi' ? 'brief' : 'how'];

const nameOf = (index: number) => {
  const name = GAMES[index];
  return name === 'custom' ? 'your own' : BUILT_IN[name].name;
};

/** The stops after the first screen, in page order. */
/** Nothing has been played with a button yet. */
const NONE = { at: 0, step: 0 };
const STOPS = ['Auction', 'Sports', 'Table', 'Live link'];
/** Shown between stops, while no words are up: on the way down, then on the way back. */
const WAY = [
  ['To the auction', 'To the sports', 'To the table', 'To the live link'],
  ['Back to the start', 'Back to the auction', 'Back to the sports', 'Back to the table'],
];
/** Seconds words take to fade. It runs on a clock, so wherever the page stops they are never left half there. */
const FADE = 0.2;
/** Too small to hold a scene and its words at once, as a phone-size page is at high zoom. It gets the plain page. */
const CRAMPED = '(max-width: 22.4375rem) and (max-height: 23.6875rem), (max-height: 19.9375rem)';
const EXAMPLE = 'Pickleball';
const OWN = GAMES.length - 1;
/** How far through a sport its score is in and everything rests. */
const SCORED = 0.76;
/** How far past the words the plain blue behind them reaches at rest, in hundredths of the window's width. */
function atRest(at: number) {
  // A phone on its side has the circle right behind the first words. The later scenes stand close to theirs.
  if (at === 0) return window.matchMedia('(max-height: 33.75rem)').matches ? 0 : -5;
  return window.matchMedia('(max-width: 47.5rem), (max-height: 33.75rem)').matches ? -8 : -5;
}
/** How far into the way to the next stop the words go. */
const LEAVE = 0.1;
/** How far down the way to a stop its words come up, and how far through the last stop its code is ready to scan. */
const arriveAt = (at: number) => (at > 0 ? 0.68 : 0.72);
const CODE = 0.24;

const CALLS = BIDS.map(({ team, bid }, i) => {
  const { short } = TEAMS[team];
  return [`${short} open at`, `${short} go to`, `${short} come back with`, `${short} jump in at`][i] + ` ${money(bid)}`;
});
const WINNER = BIDS[BIDS.length - 1];
CALLS.push(
  `${money(WINNER.bid)}, going once`,
  `${money(WINNER.bid)}, going twice`,
  `Priya goes to ${TEAMS[WINNER.team].name} for ${money(WINNER.bid)} points`,
);

const STANDINGS = [
  'One match left. Hawks lead',
  'Royals win. Level with Hawks on 4 points',
  'Royals go top on net run rate, +1.14\u00a0to\u00a0+0.38',
];

/** The same three moments for someone who can't see the columns. */
const TABLES = [
  'First, Hawks, 4 points, net run rate +0.38. Second, Royals, 2 points, +0.52. Third, Strikers, 2 points, −0.42. Fourth, Warriors, 2 points, −0.66.',
  'Level on 4 points, Hawks with a net run rate of +0.38 and Royals with +1.14. Third, Strikers, 2 points, −0.42. Fourth, Warriors, 2 points, −1.10.',
  'First, Royals, 4 points, net run rate +1.14. Second, Hawks, 4 points, +0.38. Third, Strikers, 2 points, −0.42. Fourth, Warriors, 2 points, −1.10.',
];

/** The last of them as rows, for a page without the columns. */
const FINAL = [
  ['Royals', '4', '+1.14'],
  ['Hawks', '4', '+0.38'],
  ['Strikers', '2', '\u22120.42'],
  ['Warriors', '2', '\u22121.10'],
];

/** Reads the scroll position as a stop on the court, and how far through it we are. */
function readSpot(sections: HTMLElement[]): Spot {
  const vh = window.innerHeight;
  let spot: Spot = { at: 0, u: 0, leg: 0 };
  sections.forEach((el, i) => {
    const box = el.getBoundingClientRect();
    if (box.top > 0) return;
    const dwell = box.height - vh;
    const into = -box.top;
    if (into <= dwell) spot = { at: i, u: dwell > 0 ? into / dwell : 1, leg: 0 };
    else if (i < sections.length - 1) spot = { at: i, u: 1, leg: clamp((into - dwell) / vh) };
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
  if (at === 3) return 6 + restingTable(u);
  return at === 4 && u < CODE ? 8 + CODE : null;
}

/** The scroll position as a stop, how far through it, and how many screens past its end. */
function keep(sections: HTMLElement[]) {
  const vh = window.innerHeight;
  const at = Math.max(
    0,
    sections.findLastIndex((el) => el.getBoundingClientRect().top <= 0),
  );
  const { top, height } = sections[at].getBoundingClientRect();
  const dwell = height - vh;
  return { at, u: dwell > 0 ? clamp(-top / dwell) : 0, past: Math.max(0, -top - dwell) / vh };
}
function topOf(sections: HTMLElement[], { at, u, past }: ReturnType<typeof keep>) {
  const vh = window.innerHeight;
  const { top, height } = sections[at].getBoundingClientRect();
  return Math.round(window.scrollY + top + Math.max(0, height - vh) * u + past * vh);
}

type Scene = ReturnType<(typeof import('@/components/landing/scene'))['createScene']>;

/** Beside the first step of the auction and the table, which only play as the page scrolls. Gone after that. */
const More = () => (
  <span className={s.more} aria-hidden>
    Keep scrolling <ArrowDown />
  </span>
);

/** The home page: one court from top to bottom, and a ball that follows the scroll down it. */
export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const chapters = useRef<HTMLElement>(null);
  const matches = useRef<HTMLElement>(null);
  const scene = useRef<Scene | null>(null);
  const painted = useRef(EXAMPLE);
  /** Seconds the ball should take over a jump the page has just made. */
  const jumped = useRef(0);
  /** After an arrow the page lands where it will stay, and the ball plays the last bit of that stop to catch up. */
  const trail = useRef<{ by: number; from: number; seconds: number } | null>(null);
  const reduced = useReducedMotion();
  const [called, setBeat] = useState(0);
  const [game, setGame] = useState(0);
  const [hit, setScored] = useState(false);
  const [sport, setSport] = useState('');
  const [ranked, setStanding] = useState(0);
  const [stop, setStop] = useState(0);
  const caption = useRef<HTMLParagraphElement>(null);
  const [way, setWay] = useState(WAY[0][0]);
  /** The step last played from the keyboard, so it is read out, and only it. */
  const [played, setPlayed] = useState(NONE);
  const [midway, setMidway] = useState(false);
  /** The footer slides over the chapters first, then over the top bar. What is covered can't take focus. */
  const [covered, setCovered] = useState(0);
  /** No WebGL: a plain page, with nothing to scroll through. */
  const [broken, setBroken] = useState(false);
  const cramped = useMedia(CRAMPED);
  const flat = broken || cramped;
  const wasCramped = useRef(false);
  const beat = flat ? BEATS.length - 1 : called;
  const scored = flat || hit;
  const standing = flat ? STANDINGS.length - 1 : ranked;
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
      const [{ createScene }] = await Promise.all([
        import('@/components/landing/scene'),
        document.fonts.load(`900 40px ${family}`),
        document.fonts.load(`900 condensed 40px ${family}`),
        ...[500, 800, 900].map((weight) => document.fonts.load(`${weight} 40px ${body}`)),
      ]);
      if (stopped) return;
      let court: Scene;
      try {
        court = createScene(target, { display: family, body }, siteCode());
        court.setSport(painted.current);
        target.dataset.ready = '';
      } catch {
        setBroken(true);
        return;
      }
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
          if (caught < 1) goal -= by * (1 - caught);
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
        setStanding(TABLE_BEATS.findLastIndex((b) => through(3) >= b));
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
      frame = requestAnimationFrame(draw);
      clean = () => {
        cancelAnimationFrame(frame);
        words.forEach((el) => {
          el.style.removeProperty('opacity');
          ['data-gone', 'data-faint', 'data-covered'].forEach((name) => el.removeAttribute(name));
        });
        sizes.disconnect();
        scene.current = null;
        court.dispose();
      };
    }
    void start(surface);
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
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * played, behavior: 'instant' });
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
  /** Where a stop is at rest. The code needs a moment of scroll to settle, and the ball to get to the leader. */
  function restOf(el: HTMLElement) {
    const at = [...root.current!.querySelectorAll('[data-stop]')].indexOf(el);
    if (at === 0) return 0;
    const u = flat || reduced ? 0 : at === 3 ? TABLE_STEPS[0] : at === STOPS.length ? CODE : 0;
    return startOf(el) + Math.max(2, (el.offsetHeight - window.innerHeight) * u);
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
    const u = clamp(-el.getBoundingClientRect().top / (el.offsetHeight - window.innerHeight));
    return gameAt(u).index;
  }
  function showGame(index: number, seconds = 0.6) {
    if (index < 0 || index > OWN) return;
    pressed.current = true;
    if (flat) return setGame(index);
    const el = matches.current!;
    const each = (el.offsetHeight - window.innerHeight) / GAMES.length;
    const top = startOf(el) + each * index;
    // One move of the page. The court is drawn as the ball lands, then the ball goes on to score.
    if (!jump(top + each * SCORED, seconds) || index === OWN || reduced) return;
    trail.current = { by: (SCORED - 0.27) / GAMES.length, from: performance.now() + seconds * 1000 + 50, seconds: 1.3 };
  }
  /** Plays the next bid or result, for anyone who isn't scrolling. After the last one it starts again. */
  function playNext(at: number, beats: number[], steps: number[], resting: (u: number) => number) {
    const el = root.current!.querySelectorAll<HTMLElement>('[data-stop]')[at];
    const dwell = el.offsetHeight - window.innerHeight;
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
    painted.current = name.trim() || EXAMPLE;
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
          <HeaderWayIn className={s.small} />
        </div>
      </header>
      <main className={s.main}>
        <section data-stop tabIndex={-1} aria-label="Start" className={s.hero}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <h1>
                  <span>Going once.</span> <span>Going twice.</span> <span>Game on.</span>
                </h1>
                <p>
                  Run the player auction, score matches from your phone, and share one live link with everyone.{' '}
                  <span className={s.extra}>Leave the spreadsheet at home.</span>
                </p>
                <div className={s.actions}>
                  <WayIn className={s.button} noteClassName={s.note} />
                </div>
                <button type="button" className={s.cue} onClick={() => goTo(1)}>
                  <span>{flat ? 'See how it works' : 'Follow the ball'}</span> <ArrowDown aria-hidden />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section data-stop tabIndex={-1} aria-label="Auction" className={s.auction}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <p className={s.tag}>{beat === BEATS.length - 1 ? 'Sold' : 'Up now'}: Priya Nair, bowler</p>
                <h2>
                  <span>You call the bids.</span> <span>We do the math.</span>
                </h2>
                <p className={s.long}>
                  Record each bid with one tap. We set the next price and keep enough points back to fill every squad.
                </p>
                <p className={s.short}>We set the next price and save points for a full squad.</p>
                <p className={s.now}>
                  <span>{CALLS[beat]}</span> {!still && beat === 0 && <More />}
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

        <section data-stop tabIndex={-1} ref={matches} className={s.matches} aria-label="Sports">
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                {match ? (
                  <div key={now} className={s.sport}>
                    <p className={s.tag}>
                      Built in{' '}
                      <span>
                        {game + 1} of {OWN}
                      </span>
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
                    <p className={s.how}>{howTo(now as keyof typeof BUILT_IN, flat)}</p>
                    <p className={s.brief}>{match.brief}</p>
                  </div>
                ) : (
                  <div key={now} data-own className={s.sport}>
                    <p className={s.tag}>
                      <b>+ Any other sport</b>
                      <b data-tiny>Points or sets</b>
                    </p>
                    <h2>Bring your own</h2>
                    <p className={s.how}>
                      {sport.trim()
                        ? `Your ${sport.trim()} tournament can use points or sets.`
                        : 'Score it in points or in sets.'}{' '}
                      The auction and the table work just the same.
                    </p>
                    <p className={s.brief}>
                      {flat
                        ? 'Score it in points or in sets.'
                        : sport.trim()
                          ? `Your ${sport.trim()} tournament: points or sets.`
                          : 'Points or sets. Type a name to try it.'}
                    </p>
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
                        <label htmlFor="your-sport">
                          What do you play?<span> Score in points or sets</span>
                        </label>
                        <div>
                          <input
                            ref={input}
                            id="your-sport"
                            value={sport}
                            onChange={(e) => nameSport(e.target.value)}
                            placeholder={EXAMPLE}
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
                            {sport.trim() ? 'On the court now' : 'Type a name to see it on the court'}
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

        <section data-stop tabIndex={-1} aria-label="Table" className={s.table}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <h2>The table sorts itself out</h2>
                <p className={s.long}>
                  Run a league, a knockout or both. Finish a match and the standings update, down to net run rate or
                  goal difference.
                </p>
                <p className={s.short}>Finish a match and the standings update.</p>
                <p className={s.now}>
                  <span>{STANDINGS[standing]}</span> {!still && standing === 0 && <More />}
                </p>
                {flat ? (
                  <table className={s.rows}>
                    <thead>
                      <tr>
                        {['Team', 'Points', 'Net run rate'].map((name) => (
                          <th key={name}>{name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {FINAL.map(([team, points, rate]) => (
                        <tr key={team}>
                          <th scope="row">{team}</th>
                          <td>{points}</td>
                          <td>{rate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="sr-only">Sample table. {TABLES[standing]}</p>
                )}
                {!still && (
                  <div className={s.progress} aria-hidden>
                    <i style={{ width: `${((standing + 1) / STANDINGS.length) * 100}%` }} />
                  </div>
                )}
                {!still && (
                  <button
                    type="button"
                    className={s.next}
                    onClick={() => playNext(3, TABLE_BEATS, TABLE_STEPS, restingTable)}
                  >
                    {standing < STANDINGS.length - 1 ? 'Next result' : 'Play it again'}
                  </button>
                )}
                <p className="sr-only" aria-live="polite">
                  {played.at === 3 && played.step === standing ? STANDINGS[standing] : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section data-stop tabIndex={-1} aria-label="Live link" className={s.link}>
          <div className={s.track}>
            <div className={s.pin}>
              <div data-words className={s.words}>
                <h2>One link for the whole crowd</h2>
                <p className={s.long}>
                  Share your tournament’s link once. Fans see every bid, score and change in the standings.
                  No&nbsp;account&nbsp;needed.
                </p>
                <p className={s.short}>Live bids and scores. No account needed.</p>
                <p className={s.now}>
                  <span>Know another organizer? {flat ? 'Send them this page' : 'Share Going Once with them'}</span>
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
        <div className={s.actions}>
          <WayIn className={s.button} noteClassName={s.note} />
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
