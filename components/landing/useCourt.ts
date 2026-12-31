import { useEffect, useRef, useState } from 'react';
import { siteCode } from '@/components/landing/kit';
import { BEATS, FINAL_BEATS, GAMES } from '@/components/landing/story';
import type { Asked, Court } from '@/components/landing/followScroll';
import { runCourt, type Showing } from '@/components/landing/runCourt';
import { SCORED, coveredBy, dwellOf, stopsOf, topOfLogo } from '@/components/landing/scroll';
import { useMedia, useReducedMotion } from '@/helpers/useMedia';

/** Too small to hold a scene and its words at once, as a phone-size page is at high zoom. It gets the plain page. */
const CRAMPED = '(max-width: 22.4375rem) and (max-height: 23.6875rem), (max-height: 19.9375rem)';
/** Shown between stops, while no words are up: on the way down, then on the way back. */
const WAY = {
  down: ['Friday, the auction', 'Saturday, we draw the matches', 'Sunday, the final', 'All weekend, the live link'],
  back: ['Back to the start', 'Back to Friday', 'Back to Saturday', 'Back to Sunday'],
};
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
  return (canvas: HTMLCanvasElement) => createScene(canvas, { display, body }, siteCode());
}

/** Runs the court behind the page, and keeps what the words need to know about it. */
export function useCourt() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const chapters = useRef<HTMLElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);

  const court = useRef<Court | null>(null);
  const sport = useRef('');
  const jumped: Asked['jumped'] = useRef(0);
  const trail: Asked['trail'] = useRef(null);

  const reduced = useReducedMotion();
  const cramped = useMedia(CRAMPED);
  const wasCramped = useRef(false);
  /** No WebGL, or something didn't load: a plain page, with nothing to scroll through. */
  const [broken, setBroken] = useState(false);
  const flat = broken || cramped;

  const [stop, setStop] = useState(0);
  const [beat, setBeat] = useState(0);
  const [game, setGame] = useState(0);
  const [scored, setScored] = useState(false);
  const [chase, setChase] = useState(0);
  const [way, setWay] = useState(WAY.down[0]);
  /** The step last played from the keyboard, so it is read out, and only it. */
  const [played, setPlayed] = useState(NONE);
  const [midway, setMidway] = useState(false);
  /** The footer slides over the chapters first, then over the top bar. What is covered can't take focus. */
  const [covered, setCovered] = useState(0);

  useEffect(() => {
    if (cramped) return;
    const page = {
      root: root.current!,
      canvas: canvas.current!,
      bar: bar.current!,
      chapters: chapters.current!,
      caption: caption.current!,
    };
    let stopped = false;
    let clean = () => {};

    function show({ between, scrolled, ...now }: Showing) {
      setStop(now.stop);
      setBeat(now.beat);
      setGame(now.game);
      setScored(now.scored);
      setChase(now.chase);
      setMidway(now.midway);
      setCovered(now.covered);
      if (between) setWay(WAY[between.back ? 'back' : 'down'][between.at]);
      // What a button played is old news once the page is scrolled or shows another stop.
      setPlayed((was) => (was !== NONE && (scrolled || was.at !== now.stop) ? NONE : was));
    }

    async function start() {
      const createCourt = await loadScene(page.root);
      if (stopped) return;
      const created = createCourt(page.canvas);
      created.setSport(sport.current);
      page.canvas.dataset.ready = '';
      court.current = created;
      const stopCourt = runCourt(created, page, { jumped, trail }, sport, reduced, show);
      clean = () => {
        stopCourt();
        court.current = null;
        created.dispose();
      };
    }
    // A font or the scene that won't load is no different from having no WebGL.
    start().catch(() => {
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
    const el = stopsOf(root.current!)[stop];
    const top = stop > 0 ? window.scrollY + el.getBoundingClientRect().top + 2 : 0;
    const through = cramped || stop !== 2 ? 0 : (game + SCORED) / GAMES.length;
    window.scrollTo({ top: top + dwellOf(el) * through, behavior: 'instant' });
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
      setStop(Math.max(0, at));
      setCovered(coveredBy(end, topOfLogo(bar.current!), chapters.current!.getBoundingClientRect().top));
      setMidway(at > 0 && end > window.innerHeight * 0.7);
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [flat, cramped]);

  const kick = () => court.current?.kick();
  /** Paints what the visitor plays on the court. */
  function nameSport(name: string) {
    sport.current = name;
    court.current?.setSport(name);
    if (!reduced) kick();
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
    stop,
    // The plain page has nothing to play, so it shows how each stop ends.
    beat: flat ? BEATS.length - 1 : beat,
    game,
    setGame,
    scored: flat || scored,
    chase: flat ? FINAL_BEATS.length - 1 : chase,
    way,
    played,
    setPlayed,
    midway,
    covered,
    kick,
    nameSport,
  };
}
