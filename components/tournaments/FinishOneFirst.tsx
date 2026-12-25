'use client';

import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import { Button } from '@/components/ui/button';
import { MAX_ON_AIR } from '@/convex/lib/limits';
import { PHASE_LABEL, derivePhase, type Progress } from '@/helpers/tournament';
import { useFinishTournament } from './useFinishTournament';

type Places = FunctionReturnType<typeof api.tournaments.onAir>;

/** Shown when every place on air is taken: pick one to finish and make room. */
export function FinishOneFirst({ places }: { places: Places }) {
  const { finish, busy } = useFinishTournament();
  const { mine, othersCount } = places;

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="heading text-lg">Finish one first</h3>
        <p className="mt-1 text-muted-foreground">
          {MAX_ON_AIR} tournaments are on air, which is the most at once.{' '}
          {mine.length > 0
            ? 'Mark one as finished to make room. Its live link keeps showing the results.'
            : 'Other people run all of them, so ask one of those organizers or an admin to finish one.'}
        </p>
      </div>
      {mine.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {mine.map((t) => (
            <li key={t._id} className="flex items-center gap-3 p-3 pl-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold wrap-anywhere">{t.name}</p>
                <p className="text-[0.9375rem] text-muted-foreground">{whereItIs(t)}</p>
              </div>
              <Button
                variant="secondary"
                disabled={busy}
                aria-label={`Mark ${t.name} as finished`}
                onClick={() => void finish(t)}
              >
                Mark finished
              </Button>
            </li>
          ))}
        </ul>
      )}
      {mine.length > 0 && othersCount > 0 && (
        <p className="text-muted-foreground">
          {othersCount === 1 ? 'Someone else runs the other one.' : `Other people run the other ${othersCount}.`}
        </p>
      )}
    </section>
  );
}

function whereItIs(p: Progress): string {
  const phase = derivePhase(p);
  if (phase === 'completed') return 'Every match played';
  if (phase === 'live')
    return `${p.finalsCount} of ${p.playableCount} ${p.playableCount === 1 ? 'match' : 'matches'} played`;
  return PHASE_LABEL[phase];
}
