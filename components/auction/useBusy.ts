import { useCallback, useRef, useState } from 'react';
import { useConvex } from 'convex/react';
import { toast } from 'sonner';
import { isUp, PATIENCE_MS } from '@/helpers/connection';
import { attempt } from '@/helpers/errors';

/**
 * Runs one mutation at a time: anything triggered while one is in flight is dropped. Nothing is sent without a
 * connection. Convex would keep it and send it on reconnecting, and a bid or a sale that lands minutes late can hit
 * the wrong player.
 */
export function useBusy() {
  const convex = useConvex();
  const startedAt = useRef<number | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: () => Promise<unknown>, fallback: string) => {
      if (!isUp(convex.connectionState())) {
        toast.error('Not sent. There’s no connection.', { id: 'not-sent' });
        return false;
      }
      if (startedAt.current !== null) {
        // A double tap needs no answer, but a console that has stopped responding does.
        if (Date.now() - startedAt.current > PATIENCE_MS) {
          toast.error('Not sent. Still waiting for your last tap.', { id: 'not-sent' });
        }
        return false;
      }
      startedAt.current = Date.now();
      setBusy(true);
      const ok = await attempt(action, fallback);
      startedAt.current = null;
      setBusy(false);
      return ok;
    },
    [convex],
  );

  return { busy, run };
}
