import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/helpers/useMedia';

/** Counts through a picture's moments once, then stays on the last one. Someone who wants no motion only sees that one. */
export function usePlay(moments: number, everyMs: number) {
  const isStill = useReducedMotion();
  const [moment, setMoment] = useState(0);
  const now = isStill ? moments : moment;
  useEffect(() => {
    if (now >= moments) return;
    const timer = setTimeout(() => setMoment(now + 1), everyMs);
    return () => clearTimeout(timer);
  }, [now, moments, everyMs]);
  return { now, canReplay: !isStill && now >= moments, replay: () => setMoment(0) };
}
