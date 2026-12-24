'use client';

import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { BiddingConsole } from '@/components/auction/BiddingConsole';
import { ConsoleHeader } from '@/components/auction/ConsoleHeader';
import { PlayerPicker } from '@/components/auction/PlayerPicker';
import { ResultConsole } from '@/components/auction/ResultConsole';
import { FullScreenSpinner } from '@/components/shell/Gate';
import { useTournament } from '@/components/shell/TournamentContext';

/** The auctioneer's console. Everything here shows on the live screen straight away. */
export default function AuctionConsolePage() {
  const { id } = useTournament();
  const state = useQuery(api.auction.consoleState, { tournamentId: id });

  if (!state) return <FullScreenSpinner label="Opening the auction" />;
  const { phase, activePlayer } = state;
  const bidding = phase === 'bidding' && activePlayer;

  return (
    <div className={bidding || phase === 'result' ? 'flex min-h-dvh flex-col lg:h-dvh' : 'flex min-h-dvh flex-col'}>
      <ConsoleHeader state={state} />
      {state.tournament.status === 'draft' && (
        <p className="bg-warning-tint px-4 py-2 text-center text-warning">
          Off air: spectators can’t see this yet. Tap “Off air” above to open the live link.
        </p>
      )}
      <main className="mx-auto flex w-full max-w-[110rem] flex-1 flex-col lg:min-h-0">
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
