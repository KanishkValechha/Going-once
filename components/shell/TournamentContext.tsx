'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useConvex, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id, TeamWithLogo, Tournament } from '@/types';
import type { Progress } from '@/helpers/tournament';
import { TournamentFrame } from '@/components/shell/Frames';
import { GateScreen } from '@/components/shell/Gate';
import { useTournamentDetail } from '@/components/shell/useTournamentDetail';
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
  const progress = useTournamentDetail(api.tournaments.progress, id, !!loaded) ?? known;
  const teams = useTournamentDetail(api.teams.listByTournament, id, !!loaded);

  const onHome = usePathname() === `/admin/${id}`;

  if (tournament === null) {
    return (
      <GateScreen
        title="We can’t find that tournament"
        body={<WhyMissing />}
        action={
          <Button variant="ball" size="lg" asChild>
            <Link href="/admin">Your tournaments</Link>
          </Button>
        }
      />
    );
  }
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

/** Members can also be missing from the tournament, but we don't say so. It opens by itself once they are added. */
function WhyMissing() {
  const me = useQuery(api.users.currentUser);
  return me?.role === 'member'
    ? `The link may be wrong, or you haven’t been added yet. If so, ask the organizer to add ${me.email}.`
    : 'It may have been removed, or the link is wrong.';
}

/** The current tournament, its headline counts and its teams. Always loaded, except the teams on Home. */
export function useTournament(): TournamentValue {
  const value = useContext(TournamentContext);
  if (!value) throw new Error('useTournament must be used under /admin/[tournamentId]');
  return value;
}
