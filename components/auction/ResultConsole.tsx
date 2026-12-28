'use client';

import { useMutation } from 'convex/react';
import { ArrowRight, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/types';
import { CourtLines } from '@/components/brand/CourtLines';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { figureFit, nameFit } from '@/helpers/fit';
import { formatAmount } from '@/helpers/format';
import { Kbd } from './Kbd';
import { ResultStamp } from './ResultStamp';
import type { ConsoleState } from './types';
import { useBusy } from './useBusy';
import { useShortcuts } from './useShortcuts';

/** The hammer is down. Everyone sees the result until the auctioneer moves on. */
export function ResultConsole({
  tournamentId,
  state,
  player,
}: {
  tournamentId: Id<'tournaments'>;
  state: ConsoleState;
  player: NonNullable<ConsoleState['activePlayer']>;
}) {
  const revealNext = useMutation(api.auction.revealNextPlayer);
  const nextLot = useMutation(api.auction.nextLot);
  const reopenLot = useMutation(api.auction.reopenLot);
  const { busy, run } = useBusy();
  const seen = {
    phase: 'result' as const,
    playerId: player._id,
    bidCount: state.bidCount,
    amount: player.soldPrice ?? null,
    teamId: player.soldToTeamId ?? null,
  };

  const sold = player.status === 'sold';
  const team = state.teams.find((t) => t._id === player.soldToTeamId);

  // With every squad full nobody can bid, so the only way on is out.
  const finished = state.rostersComplete;

  function next() {
    if (finished) {
      void run(() => nextLot({ tournamentId }), 'Could not wrap up the auction');
      return;
    }
    void run(async () => {
      const res = await revealNext({ tournamentId });
      if (!res.revealed) toast('That was the last player.');
    }, 'Could not bring up the next player');
  }

  useShortcuts((key) => {
    if (key !== 'n') return false;
    next();
    return true;
  });

  return (
    <div className="flex flex-1 flex-col pb-28 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:pb-0">
      <section className="court flex flex-1 flex-col items-center justify-center gap-6 px-5 py-10 text-center lg:gap-7">
        <CourtLines className="size-60 xl:size-60" />
        <div className="@container flex w-full flex-col items-center gap-3 lg:gap-4">
          <AvatarImage
            src={player.imageUrl}
            name={player.name}
            className="size-24 rounded-xl text-4xl lg:[@media(max-height:820px)]:hidden"
          />
          <h2
            style={nameFit(player.name)}
            className="display text-[min(1.875rem,var(--name-fit))] lg:text-[min(3rem,var(--name-fit))]"
          >
            {player.name}
          </h2>
        </div>
        <ResultStamp key={player._id} sold={sold} className="lg:text-8xl" />
        {sold ? (
          <div className="@container flex w-full flex-col items-center gap-4 lg:gap-6">
            <p
              style={figureFit(formatAmount(player.soldPrice))}
              className="figure text-[calc(6rem*var(--fit))] leading-[0.85]! font-black! lg:text-[calc(clamp(8rem,25dvh,14rem)*var(--fit))]"
            >
              {formatAmount(player.soldPrice)}
            </p>
            <p className="flex items-center justify-center gap-3 lg:gap-5">
              <TeamBib
                id={player.soldToTeamId}
                name={team?.name}
                className="lg:size-20 lg:rounded-xl lg:pt-2 lg:text-2xl"
              />
              <span
                style={nameFit(team?.name ?? 'Team removed')}
                className="heading text-left text-[min(1.5rem,calc(var(--name-fit)*0.8))] lg:text-[min(3rem,calc(var(--name-fit)*0.8),max(2rem,calc(var(--line-fit)*0.85)))]"
              >
                {team?.name ?? 'Team removed'}
              </span>
            </p>
          </div>
        ) : (
          <p className="max-w-xs text-lg text-white/85">{player.name} comes back once everyone else has had a turn.</p>
        )}
      </section>

      <div className="flex flex-col gap-3 px-3 pt-4 lg:mt-(--overlap) lg:justify-center lg:bg-background lg:p-10">
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-3 pt-3 pb-safe lg:static lg:border-0 lg:bg-transparent lg:p-0">
          <Button variant="ball" size="xl" disabled={busy} onClick={next} className="w-full">
            {finished ? 'Wrap up the auction' : 'Next player'} <ArrowRight />{' '}
            <Kbd className="border-ink/40 text-ink">N</Kbd>
          </Button>
        </div>
        <Button
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={() => void run(() => reopenLot({ tournamentId, seen }), 'Could not reopen this lot')}
        >
          <Undo2 /> Reopen this lot
        </Button>
        <p className="text-muted-foreground">
          {sold
            ? 'Sold to the wrong team or for the wrong amount? Reopening refunds the team and picks up at the last bid.'
            : 'Marked unsold by mistake? Reopening puts the player back up for bidding.'}
        </p>
        {!finished && (
          <Button
            variant="link"
            disabled={busy}
            onClick={() => void run(() => nextLot({ tournamentId }), 'Could not close this lot')}
            className="h-11! self-start"
          >
            Choose a player instead
          </Button>
        )}
      </div>
    </div>
  );
}
