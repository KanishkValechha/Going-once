import { useCallback, useEffect, useRef, useState } from 'react';
import { siteCode } from '@/components/landing/kit';
import { BEATS, FINAL_BEATS, GAMES } from '@/components/landing/story';
import type { Asked, Court } from '@/components/landing/followScroll';
import { runCourt, type Showing } from '@/components/landing/runCourt';
import { SCORED, coveredBy, measure, stopsOf, topOfLogo } from '@/components/landing/scroll';
import { useMedia, useReducedMotion } from '@/helpers/useMedia';

/** Too small to hold a scene and its words at once, as a phone-size page is at high zoom. It gets the plain page. */
const CRAMPED = '(max-width: 22.4375rem) and (max-height: 23.6875rem), (max-height: 19.9375rem)';
/** Shown between stops, while no words are up: on the way down, then on the way back. */
const WAY = {
  down: ['Friday, the auction', 'Saturday, we draw the matches', 'Sunday, the final', 'All weekend, the live link'],
  back: ['Back to the start', 'Back to Friday', 'Back to Saturday', 'Back to Sunday'],
};
const START: Showing = {
  stop: 0,
  beat: 0,
  game: 0,
  scored: false,
  chase: 0,
  way: 0,
  back: false,
  covered: 0,
  midway: false,
};
/** The plain page has nothing to play, so it shows how each stop ends. */
const ENDED = { beat: BEATS.length - 1, scored: true, chase: FINAL_BEATS.length - 1 };
/** Nothing has been played with a button yet. */
const NONE = { at: 0, step: 0 };

/** Loads the scene and the fonts it paints with. Returns what puts it on a canvas. */
async function loadScene(root: HTMLElement) {
  const style = getComputedStyle(root);
  const display = style.getPropertyValue('--font-anybody').trim() || 'sans-serif';
  const body = style.getPropertyValue('--font-body').trim() || 'sans-serif';
  // Each list ends with a stand-in Next makes from Arial. Most phones running Android have no Arial, and loading
  // a face that isn't there fails, so only wait for the real font, which comes first.
  const load = (font: string, list: string) => document.fonts.load(`${font} 40px ${list.split(',')[0]}`);
  const [{ createScene }] = await Promise.all([
    import('@/components/landing/scene'),
    load('900', display),
    load('900 condensed', display),
    ...[500, 800, 900].map((weight) => load(`${weight}`, body)),
  ]);
  return (canvas: HTMLCanvasElement, signal: AbortSignal) => createScene(canvas, { display, body }, siteCode(), signal);
}

/** Runs the court behind the page, and keeps what the words need to know about it. */
export function useCourt() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const chapters = useRef<HTMLElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);

  const court = useRef<(Court & { wake: () => void }) | null>(null);
  /** Settles once the last court is up or gone. They share a canvas, so the next one waits for it. */
  const before = useRef(Promise.resolve());
  /** Counts up when the court has to be built again. */
  const [rebuilt, setRebuilt] = useState(0);
  const sport = useRef('');
  const jumped: Asked['jumped'] = useRef(0);
  const trail: Asked['trail'] = useRef(null);

  const reduced = useReducedMotion();
  const cramped = useMedia(CRAMPED);
  const wasCramped = useRef(false);
  /** No WebGL, or something didn't load: a plain page, with nothing to scroll through. */
  const [broken, setBroken] = useState(false);
  const flat = broken || cramped;

  const [showing, setShowing] = useState(START);
  const { stop, game } = showing;
  /** Renders the page again only if something in it is different. The drawing loop calls this on every frame. */
  const change = useCallback((part: Partial<Showing>) => {
    const keys = Object.keys(part) as (keyof Showing)[];
    setShowing((was) => (keys.some((key) => was[key] !== part[key]) ? { ...was, ...part } : was));
  }, []);
  /** The step last played from the keyboard, so it is read out, and only it. */
  const [played, setPlayed] = useState(NONE);

  useEffect(() => {
    if (flat) return;
    const page = {
      root: root.current!,
      canvas: canvas.current!,
      bar: bar.current!,
      chapters: chapters.current!,
      caption: caption.current!,
    };
    const wanted = new AbortController();
    const { signal } = wanted;
    let clean = () => {};

    async function start() {
      const createCourt = await loadScene(page.root);
      const created = await createCourt(page.canvas, signal);
      created.setSport(sport.current);
      page.canvas.dataset.ready = '';
      // What a button played is old news once the page is scrolled.
      const { stop, wake } = runCourt(created, page, { jumped, trail }, sport, reduced, change, () => setPlayed(NONE));
      court.current = { ...created, wake };
      clean = () => {
        stop();
        court.current = null;
        created.dispose();
      };
    }
    // A font or the scene that won't load is no different from having no WebGL.
    before.current = before.current.then(start).catch(() => {
      if (!signal.aborted) setBroken(true);
    });
    return () => {
      delete page.canvas.dataset.ready;
      wanted.abort();
      clean();
    };
  }, [reduced, flat, rebuilt, change]);

  // A phone short of memory takes the drawing away while the page is in the background, and gives an empty canvas back.
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    const lose = (event: Event) => {
      // Or it never gives one back.
      event.preventDefault();
      // A court that is up goes on without a picture. One that isn't can't be finished.
      if (!court.current) setBroken(true);
    };
    const restore = () => {
      setBroken(false);
      setRebuilt((times) => times + 1);
    };
    canvas.current!.addEventListener('webglcontextlost', lose, { signal });
    canvas.current!.addEventListener('webglcontextrestored', restore, { signal });
    return () => listening.abort();
  }, []);

  // Going to the plain page or back changes every height, so stay at the same stop.
  useEffect(() => {
    if (wasCramped.current === cramped) return;
    wasCramped.current = cramped;
    const { top, dwell } = measure(root.current!).stops[stop];
    const through = cramped || stop !== 2 ? 0 : (game + SCORED) / GAMES.length;
    window.scrollTo({ top: stop > 0 ? top + 2 + dwell * through : 0, behavior: 'instant' });
  }, [cramped, stop, game]);

  // Without the court there is no drawing loop, so the top bar follows the scroll from here.
  useEffect(() => {
    if (!flat) return;
    const sections = stopsOf(root.current!);
    const footer = root.current!.querySelector('footer')!;
    const follow = () => {
      // The window has just grown: the court is about to take over, from the stop it was on.
      if (cramped && !window.matchMedia(CRAMPED).matches) return;
      const barHeight = bar.current!.offsetHeight;
      const end = footer.getBoundingClientRect().top;
      const at = sections.findLastIndex((el) => el.getBoundingClientRect().top < barHeight + 12);
      change({
        stop: Math.max(0, at),
        covered: coveredBy(end, topOfLogo(bar.current!), chapters.current!.getBoundingClientRect().top),
        midway: at > 0 && end > window.innerHeight * 0.7,
      });
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [flat, cramped, change]);

  function kick() {
    court.current?.kick();
    court.current?.wake();
  }
  /** Paints what the visitor plays on the court. */
  function nameSport(name: string) {
    sport.current = name;
    court.current?.setSport(name);
    if (reduced) court.current?.wake();
    else kick();
  }

  return {
    root,
    canvas,
    bar,
    chapters,
    caption,
    jumped,
    trail,
    reduced,
    broken,
    flat,
    ...showing,
    ...(flat ? ENDED : {}),
    setGame: (index: number) => change({ game: index }),
    way: WAY[showing.back ? 'back' : 'down'][showing.way],
    played: played.at === stop ? played : NONE,
    setPlayed,
    kick,
    nameSport,
  };
}
