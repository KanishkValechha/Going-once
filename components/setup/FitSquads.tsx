'use client';

import { useState, type ComponentProps } from 'react';
import { useMutation } from 'convex/react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { attempt } from '@/helpers/errors';

/** Changes the squad size to one that suits the players there are, without a trip to Settings. */
export function FitSquads({ squadSize, ...props }: { squadSize: number } & ComponentProps<typeof Button>) {
  const { id } = useTournament();
  const update = useMutation(api.tournaments.update);
  const [busy, setBusy] = useState(false);

  async function fit() {
    setBusy(true);
    const ok = await attempt(
      () => update({ tournamentId: id, rosterSize: squadSize }),
      'Could not change the squad size',
    );
    setBusy(false);
    if (ok) toast.success(`Squads of ${squadSize} now. You can change this in Settings.`);
  }

  return (
    <Button disabled={busy} onClick={() => void fit()} {...props}>
      Make squads of {squadSize}
    </Button>
  );
}
