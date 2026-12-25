'use client';

import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { BiddingConsole } from '@/components/auction/BiddingConsole';
import { ConsoleHeader } from '@/components/auction/ConsoleHeader';
import { PlayerPicker } from '@/components/auction/PlayerPicker';
import { ResultConsole } from '@/components/auction/ResultConsole';
import { FullScreenSpinner } from '@/components/shell/Gate';
import { useTournament } from '@/components/shell/TournamentContext';
import { cn } from '@/lib/utils';

/** The auctioneer's console. Everything here shows on the live screen straight away. */
export default function AuctionConsolePage() {
  const { id } = useTournament();
  const state = useQuery(api.auction.consoleState, { tournamentId: id });

  if (!state) return <FullScreenSpinner label="Opening the auction" />;
  const { phase, activePlayer } = state;
  const bidding = phase === 'bidding' && activePlayer;

  const onLot = bidding || phase === 'result';
  // The off-air notice sits between the header and the panel, so nothing can run behind both.
  const offAir = state.tournament.status === 'draft';

  return (
    <div
      className={cn(
        'flex min-h-dvh flex-col',
        onLot && 'lg:h-dvh',
        offAir
          ? '[--header:0px] [--overlap:0px]'
          : '[--header:calc(3.5rem+env(safe-area-inset-top))] [--overlap:4rem] lg:[--header:4rem]',
      )}
    >
      <ConsoleHeader state={state} clear={!offAir} />
      {offAir && (
        <p className="bg-warning-tint px-4 py-2 text-center text-warning">
          Off air: spectators can’t see this yet. Tap “Off air” above to open the live link.
        </p>
      )}
      <main className={cn('flex w-full flex-1 flex-col lg:min-h-0', onLot && 'lg:-mt-(--overlap) lg:bg-court')}>
        {bidding ? (
          <BiddingConsole tournamentId={id} state={state} player={activePlayer} />
        ) : phase === 'result' && activePlayer ? (
          <ResultConsole tournamentId={id} state={state} player={activePlayer} />
        ) : (
          <PlayerPicker tournamentId={id} state={state} />
        )}
      </main>
    </div>
  );
}
