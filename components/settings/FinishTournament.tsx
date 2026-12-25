'use client';

import { Flag } from 'lucide-react';
import { useTournament } from '@/components/shell/TournamentContext';
import { useFinishTournament } from '@/components/tournaments/useFinishTournament';
import { Button } from '@/components/ui/button';

/** Closes the tournament. Its live link keeps showing the results. */
export function FinishTournament() {
  const { id, tournament, progress } = useTournament();
  const { finish, busy } = useFinishTournament();

  if (tournament.status === 'completed') {
    const allPlayed = progress.playableCount > 0 && progress.finalsCount === progress.playableCount;
    return (
      <p className="text-muted-foreground">
        {allPlayed
          ? 'Finished. The live link still shows the results.'
          : 'Finished before every match was played. The live link still shows the latest scores. Go on air to reopen it.'}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-muted-foreground">Takes it off air. The live link keeps showing the results.</p>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => void finish({ ...progress, _id: id, name: tournament.name })}
      >
        <Flag /> {busy ? 'Finishing…' : 'Finish tournament'}
      </Button>
    </div>
  );
}
