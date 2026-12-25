import { useRef, type FocusEvent } from 'react';
import { clamp, ease } from '@/components/landing/kit';
import { FINAL_STEPS, GAMES, OWN, gameAt } from '@/components/landing/story';
import { CODE, SCORED, dwellOf, stopsOf } from '@/components/landing/scroll';
import type { useCourt } from '@/components/landing/useCourt';

/** Everything a button or a key does to the page: jump to a stop, show a sport, play the next step. */
export function useMoves({
  root,
  bar,
  jumped,
  trail,
  reduced,
  flat,
  stop,
  game,
  setGame,
  setPlayed,
  covered,
}: ReturnType<typeof useCourt>) {
  /** The visitor has picked a sport or gone to the matches, so on the plain page the sport is read out. */
  const picked = useRef(false);

  const startOf = (el: HTMLElement) => window.scrollY + el.getBoundingClientRect().top;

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

  /** Brings a stop to rest. The final and the code need a moment of scroll to settle. */
  function jumpToStop(at: number, seconds: number) {
    if (at === 0) return jump(0, seconds);
    const el = stopsOf(root.current!)[at];
    let u = 0;
    if (!flat && !reduced && at === 3) u = FINAL_STEPS[0];
    if (!flat && !reduced && at === 4) u = CODE;
    return jump(startOf(el) + Math.max(2, dwellOf(el) * u), seconds);
  }

  function goTo(at: number) {
    if (at === 2 && !flat) showGame(0, 0.9);
    else jumpToStop(at, 0.8 + 0.06 * Math.abs(at - stop));
    // The next Tab carries on from here, not from the link that was pressed.
    stopsOf(root.current!)[at].focus({ preventScroll: true });
  }

  /** Tabbing into words that are still fading in, or are under the footer, brings their stop to rest. */
  function settle(e: FocusEvent) {
    const words = e.target.closest<HTMLElement>('[data-words]');
    if (flat || !words) return;
    if (!words.hasAttribute('data-covered') && Number(words.style.opacity || 1) > 0.98) return;
    const at = stopsOf(root.current!).findIndex((el) => el.contains(words));
    if (at === 2) showGame(game, 0.5);
    else jumpToStop(at, 0.5);
  }

  function skip() {
    const target = covered > 1 ? root.current!.querySelector('footer')! : stopsOf(root.current!)[stop];
    target.focus({ preventScroll: true });
  }

  function showGame(index: number, seconds = 0.6) {
    if (index < 0 || index > OWN) return;
    picked.current = true;
    if (flat) return setGame(index);
    const el = stopsOf(root.current!)[2];
    const each = dwellOf(el) / GAMES.length;
    // One move of the page. The court is drawn as the ball lands, then the ball goes on to score.
    if (!jump(startOf(el) + each * (index + SCORED), seconds) || index === OWN || reduced) return;
    trail.current = { by: (SCORED - 0.27) / GAMES.length, from: performance.now() + seconds * 1000 + 50, seconds: 1 };
  }
  /** Shows the sport `by` places on from where the page is, which is ahead of the one on show while the ball flies. */
  function stepGame(by: number) {
    if (flat) return showGame(game + by);
    const el = stopsOf(root.current!)[2];
    showGame(gameAt(clamp(-el.getBoundingClientRect().top / dwellOf(el))).index + by);
  }

  /** Plays the next bid or result, for anyone who isn't scrolling. After the last one it starts again. */
  function playNext(at: number, beats: number[], steps: number[], resting: (u: number) => number) {
    const el = stopsOf(root.current!)[at];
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

  return { goTo, settle, skip, showGame, stepGame, playNext, picked };
}
