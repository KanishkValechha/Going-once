import { useCallback, useRef, useState } from 'react';
import { attempt } from '@/helpers/errors';

/** Runs one mutation at a time: anything triggered while one is in flight is dropped. */
export function useBusy() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action: () => Promise<unknown>, fallback: string) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    const ok = await attempt(action, fallback);
    running.current = false;
    setBusy(false);
    return ok;
  }, []);

  return { busy, run };
}
