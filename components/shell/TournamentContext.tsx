'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useConvex, useQuery } from 'convex/react';
import { getFunctionName, type FunctionReference, type FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import type { Id, TeamWithLogo, Tournament } from '@/types';
import { isSettingUp, type Progress } from '@/helpers/tournament';
import { TournamentFrame } from '@/components/shell/Frames';
import { GateScreen } from '@/components/shell/Gate';
import { useTournamentDetail } from '@/components/shell/useTournamentDetail';
import { SponsorsProvider } from '@/components/sponsors/SponsorsProvider';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { Button } from '@/components/ui/button';

type TournamentValue = {
  id: Id<'tournaments'>;
  tournament: Tournament;
  progress: Progress;
  teams: TeamWithLogo[];
  keep: (query: TournamentQuery) => void;
};

/** A query about one tournament. */
type TournamentQuery = FunctionReference<'query', 'public', { tournamentId: Id<'tournaments'> }>;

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

/**
 * Keeps a query's data up to date until you leave the tournament, even while no screen shows it. Convex drops what
 * nobody is watching, so without this every return to a tab would load it again.
 */
function useKeep(id: Id<'tournaments'>) {
  const convex = useConvex();
  const [kept] = useState(() => new Map<string, () => void>());
  useEffect(
    () => () => {
      kept.forEach((stop) => stop());
      kept.clear();
    },
    [id, kept],
  );
  return useCallback(
    (query: TournamentQuery) => {
      const name = getFunctionName(query);
      if (kept.has(name)) return;
      const watch = convex.watchQuery(query, { tournamentId: id });
      kept.set(
        name,
        watch.onUpdate(() => {}),
      );
    },
    [convex, id, kept],
  );
}

/** Loads the tournament once for every screen under /admin/[tournamentId]. */
export function TournamentProvider({ id, children }: { id: Id<'tournaments'>; children: ReactNode }) {
  const known = useFromDashboard(id);
  const loaded = useQuery(api.tournaments.get, { tournamentId: id });
  const tournament = loaded === undefined ? known : loaded;
  const progress = useTournamentDetail(api.tournaments.progress, id, !!loaded) ?? known;
  const teams = useTournamentDetail(api.teams.listByTournament, id, !!loaded);
  // Home waits for these while setting up. The second runs with every bid, so it stops once the auction has clearly begun.
  useTournamentDetail(api.registrationForms.get, id, !!loaded);
  const mayBeSettingUp = !progress || isSettingUp(progress, false);
  useTournamentDetail(api.auction.isPlayerUp, mayBeSettingUp ? id : 'skip', !!loaded);

  const sponsors = useTournamentDetail(api.sponsors.list, id, !!loaded);

  const keep = useKeep(id);

  const onHome = usePathname() === `/admin/${id}`;
  // Home is where the dashboard leads. It has no teams on it, only in the picture its share menu makes, so it doesn't
  // wait for them.
  const ready = !!tournament && !!progress && (!!teams || onHome);

  // Matches, Table, Squads and the auction's player list need these. They change with a score or a sale, not with every
  // bid, so they are cheap enough to fetch as soon as the first screen is up, before anyone asks.
  useEffect(() => {
    if (!ready) return;
    keep(api.bracket.view);
    keep(api.players.listByTournament);
  }, [ready, keep]);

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
  if (!tournament || !progress || !ready) {
    return <TournamentFrame id={id} tournament={tournament} live={!!progress?.liveMatchCount} />;
  }

  return (
    <TournamentContext.Provider value={{ id, tournament, progress, teams: teams ?? NO_TEAMS, keep }}>
      <SportProvider sport={tournament.sport}>
        <TeamsProvider teams={teams}>
          <SponsorsProvider sponsors={sponsors}>{children}</SponsorsProvider>
        </TeamsProvider>
      </SportProvider>
    </TournamentContext.Provider>
  );
}

/** We don't say which one it is. The tournament opens by itself once a member is added. */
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

/** Data for one tab. It stays loaded after you leave the tab, so coming back is instant. */
export function useTournamentQuery<Query extends TournamentQuery>(query: Query): FunctionReturnType<Query> | undefined {
  const { id, keep } = useTournament();
  useEffect(() => keep(query));
  return useQuery(query as TournamentQuery, { tournamentId: id });
}
