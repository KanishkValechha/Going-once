'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { Search, Shuffle, Trophy } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { Id, PlayerWithImage } from '@/types';
import { Band, PageBody } from '@/components/shell/Band';
import { AuctionBlank } from '@/components/shell/Frames';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournamentQuery } from '@/components/shell/TournamentContext';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Kbd } from './Kbd';
import { ProgressText } from './ConsoleHeader';
import type { ConsoleState } from './types';
import { useBusy } from './useBusy';
import { useShortcuts } from './useShortcuts';

/** Nobody is on the block: bring someone up at random, or choose from the pool. */
export function PlayerPicker({ tournamentId, state }: { tournamentId: Id<'tournaments'>; state: ConsoleState }) {
  const players = useTournamentQuery(api.players.listByTournament);
  const selectPlayer = useMutation(api.auction.selectPlayer);
  const revealNext = useMutation(api.auction.revealNextPlayer);
  const { busy, run } = useBusy();
  const [search, setSearch] = useState('');

  const pool = players?.filter((p) => p.status === 'available') ?? [];
  const unsold = players?.filter((p) => p.status === 'unsold') ?? [];
  const left = pool.length + unsold.length;
  const noTeams = state.teamCount === 0;
  // Without teams, or once every squad is full, nobody can bid, so there is no one to bring up.
  const canBringUp = left > 0 && !noTeams && !state.rostersComplete;

  function reveal() {
    if (canBringUp) void run(() => revealNext({ tournamentId }), 'Could not bring up a player');
  }

  useShortcuts((key) => {
    if (key !== 'n') return false;
    reveal();
    return true;
  });

  if (players === undefined) {
    return (
      <AuctionBlank>
        <LoadingNote label="Loading players" />
      </AuctionBlank>
    );
  }

  const base = `/admin/${tournamentId}`;
  const query = search.trim().toLowerCase();
  const matches = (p: PlayerWithImage) => !query || `${p.name} ${p.role ?? ''}`.toLowerCase().includes(query);
  const shownPool = pool.filter(matches);
  const shownUnsold = unsold.filter(matches);
  const finished = players.length > 0 && !noTeams && (left === 0 || state.rostersComplete);

  function describe() {
    if (players?.length === 0)
      return { title: 'No players yet', detail: 'Add the players you want to auction, then come back.' };
    if (noTeams) return { title: 'No teams yet', detail: 'Add the teams that will bid, then come back.' };
    const title = finished ? 'That’s the auction' : 'Who’s up next?';
    if (left === 0) return { title, detail: 'Every player has a team. Draw the matches when you’re ready.' };
    if (state.rostersComplete) return { title, detail: 'Every squad is full. Draw the matches when you’re ready.' };
    if (pool.length === 0)
      return { title, detail: 'Everyone has had a turn. The next player comes from the unsold list.' };
    return { title, detail: 'Bring up a player at random, or choose one from the pool below.' };
  }
  const headline = describe();

  function bringUp(playerId: Id<'players'>) {
    void run(() => selectPlayer({ tournamentId, playerId }), 'Could not bring up that player');
  }

  return (
    <>
      <Band className="flex flex-col items-start gap-6 sm:pt-10 sm:pb-14">
        <div>
          <h2 className="display text-4xl sm:text-6xl">{headline.title}</h2>
          <p className="mt-3 max-w-lg text-lg text-white/85">{headline.detail}</p>
        </div>
        {players.length === 0 || noTeams ? (
          <Button variant="ball" size="lg" asChild>
            <Link href={players.length === 0 ? `${base}/squads?view=players` : `${base}/squads`} prefetch>
              {players.length === 0 ? 'Add players' : 'Add teams'}
            </Link>
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
            {finished && (
              <Button variant="ball" size="xl" asChild>
                <Link href={`${base}/matches`} prefetch>
                  <Trophy /> Draw matches
                </Link>
              </Button>
            )}
            {canBringUp && (
              <Button variant="ball" size="xl" disabled={busy} onClick={reveal}>
                <Shuffle /> Bring up a player <Kbd className="border-ink/40 text-ink">N</Kbd>
              </Button>
            )}
          </div>
        )}
      </Band>
      <PageBody className="flex flex-col gap-6 pb-16 lg:gap-8">
        {players.length > 0 && <ProgressText state={state} className="lg:hidden" />}

        {left > 8 && (
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a player by name or role"
              aria-label="Find a player"
              className="pl-10"
            />
          </div>
        )}
        {query && shownPool.length + shownUnsold.length === 0 && (
          <p className="text-muted-foreground">No player in the pool matches “{search.trim()}”.</p>
        )}

        <PlayerGrid title="In the pool" players={shownPool} disabled={busy || !canBringUp} onSelect={bringUp} />
        <PlayerGrid title="Unsold" players={shownUnsold} disabled={busy || !canBringUp} onSelect={bringUp} />
      </PageBody>
    </>
  );
}

function PlayerGrid({
  title,
  players,
  disabled,
  onSelect,
}: {
  title: string;
  players: PlayerWithImage[];
  disabled: boolean;
  onSelect: (id: Id<'players'>) => void;
}) {
  if (players.length === 0) return null;
  return (
    <section>
      <h3 className="heading mb-3 text-2xl">
        {title} <span className="text-muted-foreground tabular-nums">{players.length}</span>
      </h3>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {players.map((p) => (
          <li key={p._id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(p._id)}
              className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-input bg-surface px-3 py-2 text-left transition-colors enabled:hover:border-court enabled:hover:bg-court-tint"
            >
              <AvatarImage src={p.imageUrl} name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                {p.role && <span className="block truncate text-[0.9375rem] text-muted-foreground">{p.role}</span>}
              </span>
              {p.isCaptain && <Badge>Captain</Badge>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
