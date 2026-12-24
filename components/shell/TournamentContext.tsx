'use client';

import { createContext, useContext, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id, TeamWithLogo, Tournament } from '@/types';
import type { Progress } from '@/helpers/tournament';
import { FullScreenSpinner, GateScreen } from '@/components/shell/Gate';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { Button } from '@/components/ui/button';

type TournamentValue = {
  id: Id<'tournaments'>;
  tournament: Tournament;
  progress: Progress;
  teams: TeamWithLogo[];
};

const TournamentContext = createContext<TournamentValue | null>(null);

/** Loads the tournament once for every screen under /admin/[tournamentId]. */
export function TournamentProvider({ id, children }: { id: Id<'tournaments'>; children: ReactNode }) {
  const tournament = useQuery(api.tournaments.get, { tournamentId: id });
  const progress = useQuery(api.tournaments.progress, { tournamentId: id });
  const teams = useQuery(api.teams.listByTournament, { tournamentId: id });

  if (tournament === null) {
    return (
      <GateScreen
        title="We can’t find that tournament"
        body="It may have been removed, or the link is wrong."
        action={
          <Button variant="ball" size="lg" asChild>
            <Link href="/admin">Your tournaments</Link>
          </Button>
        }
      />
    );
  }
  if (!tournament || !progress || !teams) return <FullScreenSpinner label="Opening tournament" />;

  return (
    <TournamentContext.Provider value={{ id, tournament, progress, teams }}>
      <SportProvider sport={tournament.sport}>
        <TeamsProvider teams={teams}>{children}</TeamsProvider>
      </SportProvider>
    </TournamentContext.Provider>
  );
}

/** The current tournament, its headline counts and its teams. Always loaded. */
export function useTournament(): TournamentValue {
  const value = useContext(TournamentContext);
  if (!value) throw new Error('useTournament must be used under /admin/[tournamentId]');
  return value;
}
