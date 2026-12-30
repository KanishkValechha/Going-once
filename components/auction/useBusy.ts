import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useConvex } from 'convex/react';
import { toast } from 'sonner';
import { isUp, PATIENCE_MS } from '@/helpers/connection';
import { attempt } from '@/helpers/errors';

/** The tap in flight. Shared, so one that is stuck still counts after leaving the console and coming back. */
let inFlight: { at: number; from: object } | null = null;

/**
 * Runs one mutation at a time, and none without a connection. Convex would keep a bid or a sale and send it on
 * reconnecting, long after the room has moved on.
 */
export function useBusy() {
  const convex = useConvex();
  const [busy, setBusy] = useState(false);
  const me = useRef({});

  /** Whether a tap can go out now. Says why not, if it needs saying. */
  const canSend = useCallback(() => {
    if (!isUp(convex.connectionState())) {
      toast.error('Not sent. There’s no connection.', { id: 'not-sent' });
      return false;
    }
    if (!inFlight) return true;
    // A double tap needs no answer. A tap somewhere else does, and so does a console that has stopped responding.
    if (inFlight.from !== me.current || Date.now() - inFlight.at > PATIENCE_MS) {
      toast.error('Not sent. Still waiting for your last tap.', { id: 'not-sent' });
    }
    return false;
  }, [convex]);

  const run = useCallback(
    async (action: () => Promise<unknown>, fallback: string) => {
      if (!canSend()) return false;
      inFlight = { at: Date.now(), from: me.current };
      setBusy(true);
      const ok = await attempt(action, fallback);
      // Draw the answer first. A tap before that would still be for the old bid.
      flushSync(() => setBusy(false));
      inFlight = null;
      return ok;
    },
    [canSend],
  );

  return { busy, run, canSend };
}
