import { useCallback, useState } from 'react';
import { useConvex } from 'convex/react';
import { toast } from 'sonner';
import { isUp, PATIENCE_MS } from '@/helpers/connection';
import { attempt } from '@/helpers/errors';

/** When the tap in flight was made. Shared, so a tap that is stuck still counts after leaving the console and coming back. */
let startedAt: number | null = null;

/**
 * Runs one mutation at a time: anything triggered while one is in flight is dropped. Nothing new is sent without a
 * connection. Convex would keep it and send it on reconnecting, and a bid or a sale that lands minutes late can hit
 * the wrong player. That can still happen to a tap already on its way when the connection goes, so nothing else is
 * sent until that one is answered.
 */
export function useBusy() {
  const convex = useConvex();
  const [busy, setBusy] = useState(false);

  /** Whether a tap can go out now. Says why not, if it needs saying. */
  const canSend = useCallback(() => {
    if (!isUp(convex.connectionState())) {
      toast.error('Not sent. There’s no connection.', { id: 'not-sent' });
      return false;
    }
    if (startedAt === null) return true;
    // A double tap needs no answer, but a console that has stopped responding does.
    if (Date.now() - startedAt > PATIENCE_MS) {
      toast.error('Not sent. Still waiting for your last tap.', { id: 'not-sent' });
    }
    return false;
  }, [convex]);

  const run = useCallback(
    async (action: () => Promise<unknown>, fallback: string) => {
      if (!canSend()) return false;
      startedAt = Date.now();
      setBusy(true);
      const ok = await attempt(action, fallback);
      startedAt = null;
      setBusy(false);
      return ok;
    },
    [canSend],
  );

  return { busy, run, canSend };
}
