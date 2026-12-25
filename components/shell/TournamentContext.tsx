'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useConvex, useQuery, useQuery_experimental } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id, TeamWithLogo, Tournament } from '@/types';
import type { Progress } from '@/helpers/tournament';
import { TournamentFrame } from '@/components/shell/Frames';
import { GateScreen } from '@/components/shell/Gate';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { Button } from '@/components/ui/button';

type TournamentValue = {
  id: Id<'tournaments'>;
  tournament: Tournament;
  progress: Progress;
  teams: TeamWithLogo[];
};

const NO_TEAMS: TeamWithLogo[] = [];

const TournamentContext = createContext<TournamentValue | null>(null);

/**
 * What the dashboard already has on this tournament, if that is where you came from. Read once, while the dashboard is
 * still on screen, so nothing stays subscribed to the whole list.
 */
function useFromDashboard(id: Id<'tournaments'>) {
  const convex = useConvex();
  const [item] = useState(() =>
    convex
      .watchQuery(api.tournaments.dashboard)
      .localQueryResult()
      ?.find((t) => t._id === id),
  );
  return item;
}

/** Loads the tournament once for every screen under /admin/[tournamentId]. */
export function TournamentProvider({ id, children }: { id: Id<'tournaments'>; children: ReactNode }) {
  const known = useFromDashboard(id);
  const loaded = useQuery(api.tournaments.get, { tournamentId: id });
  const tournament = loaded === undefined ? known : loaded;
  // With a wrong link these two fail. That is only a real error if the tournament itself is there.
  const counts = useQuery_experimental({ query: api.tournaments.progress, args: { tournamentId: id } });
  const squads = useQuery_experimental({ query: api.teams.listByTournament, args: { tournamentId: id } });
  if (loaded && counts.status === 'error') throw counts.error;
  if (loaded && squads.status === 'error') throw squads.error;
  const progress = counts.status === 'success' ? counts.data : known;
  const teams = squads.status === 'success' ? squads.data : undefined;

  const onHome = usePathname() === `/admin/${id}`;

  if (tournament === null) return <NoTournament />;
  // Home is where the dashboard leads. It has no teams on it, only in the picture its share menu makes, so it doesn't
  // wait for them.
  if (!tournament || !progress || (!teams && !onHome)) {
    return <TournamentFrame id={id} tournament={tournament} live={!!progress?.liveMatchCount} />;
  }

  return (
    <TournamentContext.Provider value={{ id, tournament, progress, teams: teams ?? NO_TEAMS }}>
      <SportProvider sport={tournament.sport}>
        <TeamsProvider teams={teams}>{children}</TeamsProvider>
      </SportProvider>
    </TournamentContext.Provider>
  );
}

/** A wrong link, or someone who hasn't been added. We don't say which. Opens by itself once they are added. */
function NoTournament() {
  const me = useQuery(api.users.currentUser);
  return (
    <GateScreen
      title="We can’t find that tournament"
      body={
        me?.role === 'member'
          ? `The link may be wrong, or you haven’t been added yet. If so, ask the organizer to add ${me.email}.`
          : 'It may have been removed, or the link is wrong.'
      }
      action={
        <Button variant="ball" size="lg" asChild>
          <Link href="/admin">Your tournaments</Link>
        </Button>
      }
    />
  );
}

/** The current tournament, its headline counts and its teams. Always loaded, except the teams on Home. */
export function useTournament(): TournamentValue {
  const value = useContext(TournamentContext);
  if (!value) throw new Error('useTournament must be used under /admin/[tournamentId]');
  return value;
}
