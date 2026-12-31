'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { Plus, Search, Users } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { Id, PlayerStatus, PlayerWithImage } from '@/types';
import { PasteList } from '@/components/squads/PasteList';
import { PlayerSheet } from '@/components/squads/PlayerSheet';
import { useTournament } from '@/components/shell/TournamentContext';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { RoleInput } from '@/components/sport/RoleInput';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';

type Filter = 'all' | PlayerStatus;

export function PlayersView({ players }: { players: PlayerWithImage[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<Id<'players'> | null>(null);
  const { id, tournament } = useTournament();

  const count = (s: PlayerStatus) => players.filter((p) => p.status === s).length;
  const needle = search.trim().toLowerCase();
  const visible = players.filter(
    (p) =>
      (filter === 'all' || p.status === filter) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.role?.toLowerCase().includes(needle)),
  );

  return (
    <div className="flex flex-col gap-5">
      <AddPlayer players={players} />
      {players.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No players yet"
          body="Add them one by one above, or paste a whole list. You don’t need any teams yet."
          action={
            tournament.status !== 'completed' && (
              <Button variant="secondary" asChild>
                <Link href={`/admin/${id}/squads?view=signups`} prefetch>
                  Let players sign up
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <Segmented
              label="Show players"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: players.length },
                { value: 'available', label: 'In pool', count: count('available') },
                { value: 'sold', label: 'Sold', count: count('sold') },
                { value: 'unsold', label: 'Unsold', count: count('unsold') },
              ]}
            />
            <div className="relative md:ml-auto md:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                aria-label="Search players"
                placeholder="Search by name or role"
                className="pl-10"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          {visible.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              {needle ? `Nobody matches “${search.trim()}”.` : 'Nobody here right now.'}
            </p>
          ) : (
            <div className="ruled md:grid md:grid-cols-2 md:gap-x-10 md:border-b-0 md:[&>:nth-child(2)]:border-t-0">
              {visible.map((p) => (
                <PlayerRow key={p._id} player={p} onOpen={() => setOpenId(p._id)} />
              ))}
            </div>
          )}
        </>
      )}
      <PlayerSheet players={players} openId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function PlayerRow({ player: p, onOpen }: { player: PlayerWithImage; onOpen: () => void }) {
  const { tournament, teams } = useTournament();
  const min = (p.isCaptain ? p.captainMinBid : undefined) ?? tournament.minBid ?? 100;
  const team = p.status === 'sold' ? teams.find((t) => t._id === p.soldToTeamId) : undefined;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-16 w-full min-w-0 items-center gap-3 ruled-row py-2.5 text-left transition-colors -outline-offset-3 hover:bg-court-tint"
    >
      <AvatarImage src={p.imageUrl} name={p.name} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{p.name}</span>
          {p.isCaptain && <Badge variant="court">Captain</Badge>}
        </span>
        <span className="block truncate text-[0.9375rem] text-muted-foreground">{p.role || 'Player'}</span>
      </span>
      {p.status === 'sold' ? (
        <span className="flex max-w-[45%] shrink-0 flex-col items-end">
          <span className="figure text-lg leading-tight">{formatAmount(p.soldPrice)}</span>
          <span className="flex max-w-full items-center gap-1.5 text-[0.9375rem] text-muted-foreground">
            <TeamBib id={p.soldToTeamId} name={team?.name} size="xs" />
            <span className="truncate">
              <span className="sr-only">Sold to </span>
              {team?.name ?? 'Removed team'}
            </span>
          </span>
        </span>
      ) : p.status === 'unsold' ? (
        <Badge variant="warning">Unsold</Badge>
      ) : (
        <span className="text-[0.9375rem] whitespace-nowrap text-muted-foreground">from {formatAmount(min)}</span>
      )}
    </button>
  );
}

function AddPlayer({ players }: { players: PlayerWithImage[] }) {
  const { id } = useTournament();
  const create = useMutation(api.players.create);
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const trimmedRole = role.trim();
    // Clear straight away so the next name can be typed while this one saves.
    setName('');
    setRole('');
    input.current?.focus();
    const ok = await attempt(
      () => create({ tournamentId: id, name: trimmed, role: trimmedRole || undefined }),
      `Could not add ${trimmed}`,
    );
    if (!ok) {
      setName((current) => current || trimmed);
      setRole((current) => current || trimmedRole);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <form onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-1 items-end gap-2">
        <Field label="Add a player" htmlFor="player-name" className="flex-[1.7]">
          <Input
            ref={input}
            id="player-name"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Role" htmlFor="player-role" className="flex-1">
          <RoleInput
            id="player-role"
            enterKeyHint="done"
            placeholder="Optional"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </Field>
        {/* Keep the keyboard up when the button is tapped. */}
        <Button type="submit" disabled={!name.trim()} onMouseDown={(e) => e.preventDefault()}>
          <Plus /> Add
        </Button>
      </form>
      <PasteList players={players} />
    </div>
  );
}
