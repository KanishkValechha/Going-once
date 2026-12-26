'use client';

import { useState, type FormEvent } from 'react';
import { useMutation } from 'convex/react';
import { ChevronRight, Crown, Search } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { otherCaptain } from '@/convex/lib/captains';
import type { Id, PlayerWithImage } from '@/types';
import { PlayerSheet } from '@/components/squads/PlayerSheet';
import { useTournament } from '@/components/shell/TournamentContext';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';

export function CaptainsView({ players }: { players: PlayerWithImage[] }) {
  const { teams } = useTournament();
  const [openId, setOpenId] = useState<Id<'players'> | null>(null);
  const captains = players.filter((p) => p.isCaptain);
  const waiting = captains.filter((p) => p.status !== 'sold');
  const assigned = captains.filter((p) => p.status === 'sold');
  const chooseButton = players.length > 0 && (
    <DialogTrigger asChild>
      <Button variant="secondary" className="sm:self-start">
        <Crown /> Choose captains
      </Button>
    </DialogTrigger>
  );

  // The first tick moves the button from the empty message to the top, so the
  // window can't live beside it: it would close. Focus goes back to whichever
  // button is there when it closes.
  return (
    <Dialog>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-muted-foreground">
            Each team has one captain. Give them to a team for a set price now, or leave them in the pool to be
            auctioned like everyone else.
          </p>
          {captains.length > 0 && chooseButton}
        </div>

        {captains.length === 0 && (
          <EmptyState
            icon={Crown}
            title="No captains yet"
            body={
              players.length > 0 && teams.length > 0
                ? 'Choose who leads each team.'
                : `Add ${players.length === 0 ? 'players' : 'teams'} first, then choose who leads each team.`
            }
            action={teams.length > 0 && chooseButton}
          />
        )}

        {waiting.length > 0 && (
          <div className="ruled">
            {waiting.map((p) => (
              <AssignRow key={p._id} player={p} players={players} />
            ))}
          </div>
        )}

        {assigned.length > 0 && (
          <div className="ruled">
            {assigned.map((p) => {
              const team = teams.find((t) => t._id === p.soldToTeamId);
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => setOpenId(p._id)}
                  className="flex min-h-16 w-full items-center gap-3 ruled-row py-2.5 text-left transition-colors -outline-offset-3 hover:bg-court-tint"
                >
                  <TeamBib id={p.soldToTeamId} name={team?.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-[0.9375rem] text-muted-foreground">
                      {team?.name ?? 'Team removed'}
                    </span>
                  </span>
                  <span className="figure text-lg">{p.soldPrice ? formatAmount(p.soldPrice) : 'Free'}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              );
            })}
          </div>
        )}
        <PlayerSheet players={players} openId={openId} onClose={() => setOpenId(null)} />
      </div>
      <DialogContent>
        <ChooseCaptains players={players} />
      </DialogContent>
    </Dialog>
  );
}

function AssignRow({ player, players }: { player: PlayerWithImage; players: PlayerWithImage[] }) {
  const { teams, tournament } = useTournament();
  const teamsWithoutCaptain = teams.filter((t) => !otherCaptain(players, t._id, player._id));
  const directAssign = useMutation(api.players.directAssign);
  const [picked, setPicked] = useState('');
  // The team they picked may get another captain before they press Assign.
  const teamId = teamsWithoutCaptain.some((t) => t._id === picked) ? picked : '';
  const [price, setPrice] = useState(String(player.captainMinBid ?? 0));
  const [busy, setBusy] = useState(false);
  const priceValue = Number(price);
  const priceValid = price.trim() !== '' && Number.isFinite(priceValue) && priceValue >= 0;

  async function assign(e: FormEvent) {
    e.preventDefault();
    if (!teamId || !priceValid) return;
    setBusy(true);
    await attempt(
      () => directAssign({ playerId: player._id, teamId: teamId as Id<'teams'>, price: priceValue }),
      `Could not assign ${player.name}`,
    );
    setBusy(false);
  }

  return (
    <form
      onSubmit={(e) => void assign(e)}
      className="flex flex-col gap-3 px-4 py-3 sm:px-5 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <AvatarImage src={player.imageUrl} name={player.name} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{player.name}</p>
          <p className="text-[0.9375rem] text-muted-foreground">
            In the pool, bidding opens at {formatAmount(player.captainMinBid ?? tournament.minBid ?? 100)}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Select value={teamId} onValueChange={setPicked}>
          <SelectTrigger aria-label={`Team for ${player.name}`} className="min-w-0 flex-1 md:w-52 [&>span]:truncate">
            <SelectValue placeholder="Team" />
          </SelectTrigger>
          <SelectContent>
            {teamsWithoutCaptain.map((t) => (
              <SelectItem key={t._id} value={t._id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="number"
          min={0}
          aria-label={`Price for ${player.name}`}
          aria-invalid={!priceValid}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-22 shrink-0"
        />
        <Button type="submit" disabled={busy || !teamId || !priceValid}>
          Assign
        </Button>
      </div>
    </form>
  );
}

/** Tick players on and off as captains. Each tick saves on its own. */
function ChooseCaptains({ players }: { players: PlayerWithImage[] }) {
  const { teams } = useTournament();
  const update = useMutation(api.players.update);
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const visible = players.filter((p) => p.name.toLowerCase().includes(needle));
  const chosen = players.filter((p) => p.isCaptain).length;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Choose captains</DialogTitle>
        <DialogDescription>
          {chosen} of {teams.length} chosen{chosen >= teams.length && '. Untick one to swap.'}
        </DialogDescription>
      </DialogHeader>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Search players"
          placeholder="Search players"
          className="pl-10"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <ul className="-my-2 divide-y divide-border sm:max-h-[45vh] sm:overflow-y-auto">
        {visible.map((p) => {
          const team = p.status === 'sold' ? teams.find((t) => t._id === p.soldToTeamId) : undefined;
          const captainTaken = !p.isCaptain && !!team && otherCaptain(players, team._id, p._id) !== null;
          const disabled = !p.isCaptain && (captainTaken || chosen >= teams.length);
          return (
            <li key={p._id}>
              <label
                className={cn(
                  'flex min-h-13 items-center gap-3 px-1 py-1.5',
                  disabled ? 'cursor-not-allowed text-muted-foreground' : 'cursor-pointer',
                )}
              >
                <Checkbox
                  checked={p.isCaptain}
                  disabled={disabled}
                  onCheckedChange={(c) =>
                    void attempt(() => update({ playerId: p._id, isCaptain: c === true }), `Could not update ${p.name}`)
                  }
                />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                <span className="max-w-[50%] truncate text-[0.9375rem] text-muted-foreground">
                  {captainTaken ? 'Team has a captain' : p.role}
                </span>
              </label>
            </li>
          );
        })}
        {visible.length === 0 && <li className="py-6 text-center text-muted-foreground">Nobody matches.</li>}
      </ul>
      <DialogFooter>
        <DialogClose asChild>
          <Button>Done</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}
