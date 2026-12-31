import { useEffect, useRef, useState } from 'react';
import { problemWith, stepsFor, type Answers } from './answers';

/** Shorter than anybody reads a question, so a second Enter this soon was meant for the one before. */
const DOUBLE_ENTER_MS = 300;

/** In the address as "Step 2" is on the page. The first question has none. */
function positionInAddress() {
  const step = parseInt(new URLSearchParams(window.location.search).get('step') ?? '1');
  return step > 0 ? step - 1 : 0;
}

/**
 * A reload stays on its question. An address that was typed or pasted starts at the first one, because the questions
 * before it aren't in the browser's history to go back to. So does every reload in a browser that can't tell, like Safari
 * before 26.2.
 */
function startingPosition() {
  const position = positionInAddress();
  const history = window.navigation as Navigation | undefined;
  const first = history?.entries()[history.currentEntry!.index - position];
  return first?.sameDocument ? position : 0;
}

/**
 * Which question is on screen. Each one is an entry in the browser's history, so Back and Forward go through them and a
 * reload stays on the same one.
 */
export function useQuestions(answers: Answers) {
  const isLeaving = useRef(false);
  const isGone = useRef(false);
  const shownAt = useRef(0);

  const steps = stepsFor(answers.sport);
  const firstProblem = steps.findIndex((step) => problemWith(step, answers) !== null);
  /** As far as the answers go. */
  const furthest = firstProblem === -1 ? steps.length - 1 : firstProblem;
  const [index, setIndex] = useState(() => Math.min(startingPosition(), furthest));

  useEffect(() => {
    const follow = () => {
      if (isLeaving.current) return;
      const position = positionInAddress();
      // The browser's Forward can't pass a question that still needs an answer.
      if (position > furthest) window.history.go(furthest - position);
      else setIndex(position);
    };
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, [furthest]);

  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
    };
  }, []);

  // They only differ when the page opens on a question that can't be shown yet.
  useEffect(() => {
    if (index === positionInAddress()) return;
    window.history.replaceState(null, '', index === 0 ? window.location.pathname : `?step=${index + 1}`);
  }, [index]);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [index]);

  return {
    steps,
    index,
    firstProblem,
    isTooSoon: () => performance.now() - shownAt.current < DOUBLE_ENTER_MS,
    goTo(next: number) {
      if (next < index) return window.history.go(next - index);
      for (let entry = index + 1; entry <= next; entry++) window.history.pushState(null, '', `?step=${entry + 1}`);
      setIndex(next);
    },
    /**
     * Goes back to the first question's entry, so whatever replaces it has none of the questions behind it. Resolves to
     * whether anybody is still here, because the browser's Back can leave while the tournament is being created.
     */
    async rewind() {
      const behind = positionInAddress();
      if (isGone.current || behind === 0) return !isGone.current;
      isLeaving.current = true;
      const arrived = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
      window.history.go(-behind);
      await arrived;
      return true;
    },
  };
}
