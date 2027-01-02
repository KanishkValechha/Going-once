'use client';

import { useMutation } from 'convex/react';
import { Undo2 } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/types';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { figureFit, lineFit, nameFit } from '@/helpers/fit';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';
import { CallTrack } from './CallTrack';
import { Kbd } from './Kbd';
import { NextBidControl } from './NextBidControl';
import { TeamTile } from './TeamTile';
import type { ConsoleState } from './types';
import { useBusy } from './useBusy';
import { useNextBid } from './useNextBid';
import { useShortcuts } from './useShortcuts';

type Lot = NonNullable<ConsoleState['activePlayer']>;

/** Number keys follow the keyboard: 1 to 9, then 0 for the tenth team. */
const shortcutFor = (index: number) => (index < 9 ? String(index + 1) : index === 9 ? '0' : null);

/** A player is on the block: take bids, make the call, sell. */
export function BiddingConsole({
  tournamentId,
  state,
  player,
}: {
  tournamentId: Id<'tournaments'>;
  state: ConsoleState;
  player: Lot;
}) {
  const placeBid = useMutation(api.auction.placeBid);
  const undoBid = useMutation(api.auction.undoBid);
  const setCall = useMutation(api.auction.setCall);
  const markSold = useMutation(api.auction.markSold);
  const markUnsold = useMutation(api.auction.markUnsold);
  const confirm = useConfirm();
  const { run, canSend } = useBusy();

  const { currentBid, leadingTeamId, bidCount, call, teams, tournament } = state;
  const leader = teams.find((t) => t._id === leadingTeamId) ?? null;
  const seen = {
    phase: 'bidding' as const,
    playerId: player._id,
    bidCount,
    amount: currentBid,
    teamId: leadingTeamId,
  };
  const next = useNextBid({
    currentBid,
    minBid: player.minBid,
    minIncrement: tournament.minBidIncrement,
    resetKey: `${player._id}:${bidCount}:${currentBid}`,
  });

  /**
   * The leader can't raise itself by accident, only with an amount typed in.
   * A full squad's `maxBid` is 0, which would still allow a bid of 0.
   */
  const canBid = (t: ConsoleState['teams'][number]) =>
    !next.problem &&
    t.playersWon < tournament.rosterSize &&
    !t.captainTaken &&
    next.amount <= t.maxBid &&
    (t._id !== leadingTeamId || !next.isAuto);

  function bid(team: ConsoleState['teams'][number]) {
    if (!canBid(team)) return;
    void run(
      () => placeBid({ tournamentId, teamId: team._id, overrideAmount: next.amount, seen }),
      'Could not place that bid',
    );
  }

  function undo() {
    if (leader) void run(() => undoBid({ tournamentId, seen }), 'Could not undo the bid');
  }

  function sell() {
    if (leader) void run(() => markSold({ tournamentId, seen }), 'Could not sell the player');
  }

  function advance() {
    if (!leader) return;
    if (call === 2) return sell();
    void run(() => setCall({ tournamentId, call: call === 1 ? 2 : 1, seen }), 'Could not make the call');
  }

  async function unsold() {
    if (!canSend()) return;
    if (leader) {
      const ok = await confirm({
        title: `Mark ${player.name} unsold?`,
        body: `${leader.name} is leading at ${formatAmount(currentBid)}. The bids won’t count.`,
        action: 'Mark unsold',
        destructive: true,
      });
      if (!ok) return;
    }
    void run(() => markUnsold({ tournamentId, seen }), 'Could not mark the player unsold');
  }

  useShortcuts((key) => {
    if (/^\d$/.test(key)) {
      const team = teams[key === '0' ? 9 : Number(key) - 1];
      if (team) bid(team);
      return !!team;
    }
    if (key === 'u') undo();
    else if (key === 'x') void unsold();
    else if (key === 'space' || key === 'enter') advance();
    else return false;
    return true;
  });

  return (
    <div className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
      <div className="lg:court contents lg:flex lg:min-h-0 lg:flex-col lg:gap-5 lg:p-6 lg:pt-[calc(1.5rem+var(--overlap))]">
        <MobileLot player={player} currentBid={currentBid} leader={leader} call={call ?? 0} />
        <DesktopLot player={player} currentBid={currentBid} leader={leader} call={call ?? 0} onSellNow={sell} />

        {/* Phone: fixed under the thumb. Desktop: under the lot. */}
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-border bg-surface px-3 pt-3 pb-safe lg:static lg:border-0 lg:bg-transparent lg:p-0">
          {call === 1 && leader && (
            <Button variant="secondary" onClick={sell} className="lg:hidden">
              Sell now for {formatAmount(currentBid)}
            </Button>
          )}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="xl"
              disabled={!leader}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                undo();
              }}
              className="px-4 text-base lg:px-5"
            >
              <Undo2 className="size-5" />
              <span className="max-lg:sr-only">Undo</span>
              <Kbd>U</Kbd>
            </Button>
            <Button
              variant="secondary"
              size="xl"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                void unsold();
              }}
              className="px-4 text-base lg:px-5"
            >
              Unsold <Kbd>X</Kbd>
            </Button>
            <Button
              variant="ball"
              size="xl"
              disabled={!leader}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                advance();
              }}
              className="min-w-0 flex-1 shrink px-3"
            >
              {!leader ? (
                <span className="text-base font-semibold">Waiting for a bid</span>
              ) : call === 2 ? (
                <span className="flex min-w-0 flex-col items-center leading-tight">
                  Sold
                  <span className="max-w-full truncate text-[0.9375rem] font-semibold">to {leader.name}</span>
                </span>
              ) : call === 1 ? (
                'Going twice'
              ) : (
                'Going once'
              )}
              <Kbd className="border-ink/40 text-ink">Space</Kbd>
            </Button>
          </div>
        </div>
      </div>

      <section
        aria-label="Bids"
        className={cn(
          'flex flex-1 flex-col gap-3 px-3 pt-3 lg:mt-(--overlap) lg:min-h-0 lg:gap-5 lg:bg-background lg:p-6',
          call === 1 ? 'pb-40' : 'pb-28',
        )}
      >
        <NextBidControl bid={next} />
        <div
          className={cn(
            'grid flex-1 auto-rows-[minmax(7rem,1fr)] grid-cols-2 gap-2 lg:min-h-0 lg:gap-3 lg:overflow-y-auto',
            teams.length > 8 && 'lg:grid-cols-3',
          )}
        >
          {teams.map((t, i) => (
            <TeamTile
              key={t._id}
              id={t._id}
              name={t.name}
              playersWon={t.playersWon}
              rosterSize={tournament.rosterSize}
              maxBid={t.maxBid}
              amount={next.problem ? 0 : next.amount}
              leading={t._id === leadingTeamId}
              low={t.budgetStatus === 'low'}
              captainTaken={t.captainTaken}
              disabled={!canBid(t)}
              shortcut={shortcutFor(i)}
              onBid={() => bid(t)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

type LotProps = {
  player: Lot;
  currentBid: number | null;
  leader: ConsoleState['teams'][number] | null;
  call: 0 | 1 | 2;
};

const lotLine = (player: Lot) => [player.isCaptain ? 'Captain' : null, player.role].filter(Boolean).join(', ');

function MobileLot({ player, currentBid, leader, call }: LotProps) {
  return (
    <section
      aria-label="Player on the block"
      className="court sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 flex flex-col gap-3 overflow-visible! px-3 py-3 lg:hidden"
    >
      <div className="flex items-center gap-3">
        <AvatarImage src={player.imageUrl} name={player.name} className="size-14 text-xl" />
        <div className="min-w-0 flex-1">
          <h2 style={lineFit(player.name)} className="heading line-clamp-2 text-xl">
            {player.name}
          </h2>
          <p className="truncate text-[0.9375rem] text-white/80">
            {currentBid === null
              ? `Opens at ${formatAmount(player.minBid)}`
              : (player.role ?? (player.isCaptain ? 'Captain' : 'Player'))}
          </p>
        </div>
        <div className="flex max-w-[45%] flex-col items-end gap-1">
          <p
            key={currentBid ?? 'none'}
            className="figure proportional-nums! animate-bid-pop text-[2.75rem] font-black!"
          >
            {currentBid === null ? '–' : formatAmount(currentBid)}
          </p>
          <p className="flex max-w-full items-center gap-1.5 text-[0.9375rem] font-semibold">
            {leader ? (
              <>
                <TeamBib id={leader._id} name={leader.name} size="xs" />
                <span className="truncate">{leader.name}</span>
              </>
            ) : (
              <span className="text-white/80">No bids yet</span>
            )}
          </p>
        </div>
      </div>
      <CallTrack step={call} size="sm" quiet />
    </section>
  );
}

function DesktopLot({ player, currentBid, leader, call, onSellNow }: LotProps & { onSellNow: () => void }) {
  const amount = formatAmount(currentBid ?? player.minBid);
  return (
    <section aria-label="Player on the block" className="hidden min-h-0 flex-1 flex-col lg:flex">
      <div className="flex items-center gap-5">
        <AvatarImage src={player.imageUrl} name={player.name} className="size-24 rounded-xl text-4xl" />
        <div className="@container min-w-0 flex-1">
          <h2 style={nameFit(player.name)} className="display text-[min(2.25rem,var(--name-fit))]">
            {player.name}
          </h2>
          <p className="mt-2 text-lg text-white/85">{lotLine(player)}</p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center py-4">
        <p className="text-lg text-white/85">{leader ? 'Current bid' : 'No bids yet, opens at'}</p>
        <p
          key={currentBid ?? 'none'}
          style={figureFit(amount)}
          className={cn(
            'figure proportional-nums! animate-bid-pop text-[calc(clamp(8rem,24dvh,15rem)*var(--fit))] font-black!',
          )}
        >
          {amount}
        </p>
        <div className="mt-3 flex h-14 items-center gap-3">
          {leader && (
            <>
              <TeamBib id={leader._id} name={leader.name} size="lg" />
              <p className="heading min-w-0 flex-1 truncate text-2xl">{leader.name}</p>
              {/* In the lot rather than by the call button, so that button never moves between calls. */}
              {call === 1 && (
                <Button variant="on-court" onClick={onSellNow}>
                  Sell now
                </Button>
              )}
            </>
          )}
        </div>
      </div>
      <CallTrack step={call} quiet />
    </section>
  );
}
