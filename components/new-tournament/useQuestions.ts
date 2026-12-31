import { useEffect, useRef, useState } from 'react';
import { problemWith, stepsFor, type Answers } from './answers';

/** Shorter than anybody reads a question, so a second Enter this soon was meant for the one before. */
const DOUBLE_ENTER_MS = 300;

/** In the address as "Step 2" is on the page. The first question has none. */
const positionInAddress = () => Number(new URLSearchParams(window.location.search).get('step') ?? 1) - 1;

/**
 * A reload stays on its question. A link straight to one starts at the first, because the browser has no questions to go
 * back to.
 */
function startingPosition() {
  const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return load.type === 'navigate' ? 0 : positionInAddress();
}

/**
 * Which question is on screen. Each one is an entry in the browser's history, so Back and Forward go through them and a
 * reload stays on the same one.
 */
export function useQuestions(answers: Answers) {
  const [position, setPosition] = useState(startingPosition);
  const isLeaving = useRef(false);
  const isGone = useRef(false);
  const shownAt = useRef(0);

  const steps = stepsFor(answers.sport);
  const firstProblem = steps.findIndex((step) => problemWith(step, answers) !== null);
  // Forward in the browser can't jump past a question that still needs an answer.
  const index = Math.min(position, steps.length - 1, firstProblem === -1 ? position : firstProblem);

  useEffect(() => {
    const follow = () => {
      if (!isLeaving.current) setPosition(positionInAddress());
    };
    window.addEventListener('popstate', follow);
    isGone.current = false;
    return () => {
      window.removeEventListener('popstate', follow);
      isGone.current = true;
    };
  }, []);

  useEffect(() => {
    if (startingPosition() !== positionInAddress()) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [index]);

  return {
    steps,
    index,
    firstProblem,
    isTooSoon: () => performance.now() - shownAt.current < DOUBLE_ENTER_MS,
    goTo(next: number) {
      if (next < position) return window.history.go(next - position);
      for (let entry = position + 1; entry <= next; entry++) window.history.pushState(null, '', `?step=${entry + 1}`);
      setPosition(next);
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
