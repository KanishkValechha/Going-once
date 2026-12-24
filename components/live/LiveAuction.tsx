'use client';

import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import { CallTrack } from '@/components/auction/CallTrack';
import { figureFit } from '@/components/auction/figureFit';
import { ResultStamp } from '@/components/auction/ResultStamp';
import { CourtLines } from '@/components/brand/CourtLines';
import { LogoMark } from '@/components/brand/Logo';
import { LiveSquads } from '@/components/live/LiveSquads';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Spinner } from '@/components/ui/spinner';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';

type Ticker = FunctionReturnType<typeof api.auction.liveTicker>;

/**
 * The auction as the room sees it: one column on a phone, and a stage with the
 * squads alongside on a projector or TV.
 */
export function LiveAuction({ token }: { token: string }) {
  const ticker = useQuery(api.auction.liveTicker, { token });
  if (ticker === undefined) return <Spinner label="Joining the auction" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:grid-cols-[minmax(0,1fr)_34rem]">
      <Stage ticker={ticker} />
      <section>
        <h2 className="heading mb-3 text-xl">Squads</h2>
        <LiveSquads token={token} stage />
      </section>
      <p className="sr-only" aria-live="polite">
        {announce(ticker)}
      </p>
    </div>
  );
}

/** One plain sentence for screen readers each time something changes. */
function announce(t: Ticker): string {
  if (t.phase === 'result') {
    return t.sold
      ? `${t.player.name} sold to ${t.soldTeam?.name ?? 'a team'} for ${formatAmount(t.soldPrice)}.`
      : `${t.player.name} unsold.`;
  }
  if (t.phase !== 'bidding') return 'Waiting for the next player.';
  if (!t.leadingTeam) return `${t.player.name} is up. No bids yet.`;
  const call = t.call === 1 ? ' Going once.' : t.call === 2 ? ' Going twice.' : '';
  return `${t.leadingTeam.name} lead at ${formatAmount(t.currentBid)}.${call}`;
}

const STAGE = 'court flex flex-col rounded-xl p-5 sm:p-8 lg:min-h-[calc(100dvh-9rem)] lg:p-10';

function Stage({ ticker }: { ticker: Ticker }) {
  if (ticker.phase === 'idle' || ticker.phase === 'invalid') {
    return (
      <section className={`${STAGE} min-h-80 items-center justify-center gap-5 text-center`}>
        <CourtLines variant="centre" />
        <LogoMark className="h-24 text-ball lg:h-40" />
        <h2 className="display text-4xl lg:text-7xl">Next player soon</h2>
        <p className="max-w-md text-lg text-white/85 lg:max-w-2xl lg:text-2xl">
          Bids show up here the moment they’re called.
        </p>
      </section>
    );
  }

  const { player } = ticker;

  if (ticker.phase === 'result') {
    return (
      <section className={`${STAGE} items-center justify-center gap-7 py-10! text-center lg:gap-10`}>
        <CourtLines variant="centre" />
        <div className="flex flex-col items-center gap-3 lg:gap-5">
          <AvatarImage
            src={player.imageUrl}
            name={player.name}
            className="size-24 rounded-xl text-4xl lg:size-36 lg:text-6xl"
          />
          <h2 className="display text-4xl lg:text-6xl">{player.name}</h2>
        </div>
        <ResultStamp
          key={player.name}
          sold={ticker.sold}
          className={
            ticker.sold ? 'text-7xl lg:text-9xl' : 'text-[clamp(2.5rem,13.5vw,4.5rem)] lg:text-8xl 2xl:text-9xl'
          }
        />
        {ticker.sold && (
          <div className="flex flex-col items-center gap-3 lg:gap-5">
            <p className="figure text-6xl text-ball lg:text-8xl">{formatAmount(ticker.soldPrice)}</p>
            <p className="flex items-center gap-3 lg:gap-4">
              <TeamBib name={ticker.soldTeam?.name} size="lg" />
              <span className="heading text-left text-2xl lg:text-4xl">{ticker.soldTeam?.name}</span>
            </p>
          </div>
        )}
      </section>
    );
  }

  const amount = formatAmount(ticker.currentBid ?? player.minBid);

  return (
    <section className={STAGE}>
      <CourtLines />
      <div className="flex items-center gap-4 lg:gap-7">
        <AvatarImage
          src={player.imageUrl}
          name={player.name}
          className="size-20 rounded-xl text-3xl lg:size-40 lg:text-6xl"
        />
        <div className="min-w-0">
          <h2 className="display text-3xl break-words lg:text-6xl xl:text-7xl">{player.name}</h2>
          {player.role && <p className="mt-2 text-lg text-white/85 lg:mt-3 lg:text-2xl">{player.role}</p>}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center py-7 lg:py-6">
        <p className="text-lg text-white/85 lg:text-2xl">
          {ticker.leadingTeam ? 'Current bid' : 'No bids yet, opens at'}
        </p>
        <p
          key={ticker.currentBid ?? 'none'}
          style={figureFit(amount)}
          className={cn(
            'figure animate-bid-pop text-[calc(clamp(6rem,33vw,9rem)*var(--fit))] lg:text-[calc(clamp(10rem,min(17vw,30dvh),20rem)*var(--fit))]',
            ticker.currentBid === null ? 'text-white/50' : 'text-ball',
          )}
        >
          {amount}
        </p>
        <div className="mt-4 flex min-h-14 items-center gap-3 lg:mt-6 lg:min-h-20 lg:gap-5">
          {ticker.leadingTeam && (
            <>
              <TeamBib name={ticker.leadingTeam.name} size="lg" className="lg:size-20 lg:pt-2 lg:text-2xl" />
              <p className="heading min-w-0 text-2xl break-words lg:text-5xl">{ticker.leadingTeam.name}</p>
            </>
          )}
        </div>
      </div>

      <CallTrack step={ticker.call ?? 0} size="lg" />
    </section>
  );
}
