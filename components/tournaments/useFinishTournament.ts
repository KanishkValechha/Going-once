'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useConfirm } from '@/components/ui/confirm';
import { attempt } from '@/helpers/errors';
import type { Progress } from '@/helpers/tournament';
import type { Id } from '@/types';

type Finishable = Pick<Progress, 'matchCount' | 'playableCount' | 'finalsCount'> & {
  _id: Id<'tournaments'>;
  name: string;
};

/** Marks a tournament as finished, after saying what is still unplayed. */
export function useFinishTournament() {
  const complete = useMutation(api.tournaments.complete);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function finish(t: Finishable) {
    const left = t.playableCount - t.finalsCount;
    const unplayed =
      t.matchCount === 0
        ? 'No matches have been drawn yet. '
        : left > 0
          ? `${left} ${left === 1 ? 'match has' : 'matches have'} no result yet. `
          : '';
    const ok = await confirm({
      title: `Finish ${t.name}?`,
      body: `${unplayed}It goes off air and the live link keeps showing the latest results. You can go on air again later.`,
      action: 'Finish tournament',
    });
    if (!ok) return;
    setBusy(true);
    if (await attempt(() => complete({ tournamentId: t._id }), 'Could not finish the tournament')) {
      toast.success(`${t.name} is finished`);
    }
    setBusy(false);
  }

  return { finish, busy };
}
