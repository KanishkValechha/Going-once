import { useEffect, useState } from 'react';

const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts through a picture's moments once, then stays on the last one. Someone who wants no motion only sees that one. */
export function usePlay(moments: number, everyMs: number) {
  const [now, setNow] = useState(() => (isStill() ? moments : 0));
  useEffect(() => {
    if (now >= moments) return;
    const timer = setTimeout(() => setNow(now + 1), everyMs);
    return () => clearTimeout(timer);
  }, [now, moments, everyMs]);
  return { now, canReplay: now >= moments && !isStill(), replay: () => setNow(0) };
}
