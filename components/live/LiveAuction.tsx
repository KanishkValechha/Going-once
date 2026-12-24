'use client';

import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import { CallTrack } from '@/components/auction/CallTrack';
import { ResultStamp } from '@/components/auction/ResultStamp';
import { CourtLines } from '@/components/brand/CourtLines';
import { Watermark } from '@/components/brand/Logo';
import { LiveSquads } from '@/components/live/LiveSquads';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Spinner } from '@/components/ui/spinner';
import { figureFit, nameFit, nameWidth } from '@/helpers/fit';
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
    <main className="grid flex-1 lg:-mt-(--header) lg:bg-court max-lg:content-start lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:grid-cols-[minmax(0,1fr)_34rem] tv:grid-cols-[minmax(0,1fr)_42rem]">
      <Stage ticker={ticker} />
      <section className="bg-background px-4 py-6 sm:px-6 lg:mt-(--header) lg:px-8">
        <div className="tv:[zoom:1.4]">
          <h2 className="heading mb-3 text-2xl">Squads</h2>
          <LiveSquads token={token} stage />
        </div>
      </section>
      <p className="sr-only" aria-live="polite">
        {announce(ticker)}
      </p>
    </main>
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

// From `lg` up it stays the height of the window, however long the list of squads beside it gets.
const STAGE =
  'lg:sticky lg:top-0 lg:h-dvh lg:self-start court flex flex-col px-4 pt-4 pb-6 sm:px-6 sm:pb-8 lg:px-10 lg:pt-[calc(var(--header)+1.5rem)] lg:pb-8';

function Stage({ ticker }: { ticker: Ticker }) {
  if (ticker.phase === 'idle' || ticker.phase === 'invalid') {
    return (
      <section className={`${STAGE} min-h-80 items-center justify-center gap-5 text-center`}>
        <Watermark />
        <h2 className="display text-4xl lg:text-7xl">Next player soon</h2>
        <p className="max-w-md text-lg text-white/85 lg:max-w-2xl lg:text-2xl">
          Bids show up here the moment they’re called.
        </p>
      </section>
    );
  }

  const { player } = ticker;

  if (ticker.phase === 'result') {
    const long = nameWidth(player.name) > 10.5;
    const buyer = ticker.soldTeam?.name ?? '';
    return (
      <section
        className={`${STAGE} items-center justify-center gap-7 text-center max-lg:py-10 lg:gap-[min(2rem,3.5dvh)]`}
      >
        <CourtLines className="size-60 xl:size-60" />
        <div className="@container flex w-full flex-col items-center gap-3 lg:gap-5 tv:flex-row tv:justify-center tv:gap-9">
          <AvatarImage
            src={player.imageUrl}
            name={player.name}
            className={cn(
              'size-24 rounded-xl text-4xl lg:text-5xl lg:max-xl:hidden xl:size-28 xl:max-[1700px]:[@media(max-height:860px)]:hidden tv:size-32',
              // A long name takes two lines on a laptop, and the photo's room with it. On a projector they share a row.
              long && 'lg:max-[1700px]:hidden',
            )}
          />
          <h2
            style={nameFit(player.name)}
            className={cn(
              'display text-[min(2.25rem,var(--name-fit))] lg:text-[min(3.75rem,7dvh,var(--name-fit))] tv:text-left tv:text-[min(6rem,9dvh,calc(var(--name-fit)-1rem))]',
              // One word to a line, so a long first and last name still sit centred beside the photo.
              long && player.name.trim().split(/\s+/).length === 2 && 'tv:w-min',
            )}
          >
            {player.name}
          </h2>
        </div>
        <ResultStamp
          key={player.name}
          sold={ticker.sold}
          className={
            ticker.sold
              ? 'text-7xl lg:text-[min(8rem,14dvh)] tv:text-[min(12rem,17.5dvh)]'
              : 'text-[clamp(2.5rem,13.5vw,4.5rem)] lg:text-8xl 2xl:text-9xl tv:text-[min(11rem,17.5dvh)]'
          }
        />
        {ticker.sold && (
          <div className="@container flex w-full flex-col items-center gap-4 lg:gap-6">
            <p
              style={figureFit(formatAmount(ticker.soldPrice))}
              className="figure text-[calc(6rem*var(--fit))] leading-[0.85]! font-black! lg:text-[calc(clamp(8rem,24dvh,16rem)*var(--fit))] tv:text-[calc(min(17rem,25dvh)*var(--fit))]"
            >
              {formatAmount(ticker.soldPrice)}
            </p>
            <p className="flex items-center justify-center gap-3 lg:gap-4 tv:gap-6">
              <TeamBib
                name={ticker.soldTeam?.name}
                size="lg"
                className="lg:size-20 lg:rounded-xl lg:pt-2 lg:text-2xl tv:size-[min(6rem,10dvh)] tv:rounded-2xl tv:pt-3 tv:text-3xl"
              />
              {/* The bib takes about a seventh of the row. The name shrinks a little to stay on one line in the rest. */}
              <span
                style={nameFit(buyer)}
                className="heading text-left text-[min(1.5rem,calc(var(--name-fit)*0.8))] lg:text-[min(3rem,calc(var(--name-fit)*0.8),max(2rem,calc(var(--line-fit)*0.85)))] tv:text-[min(4.5rem,7.5dvh,calc(var(--name-fit)*0.85),max(2.75rem,calc(var(--line-fit)*0.85)))]"
              >
                {buyer}
              </span>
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
          className="size-20 rounded-xl text-3xl lg:size-[min(10rem,16dvh)] lg:text-6xl"
        />
        <div className="@container min-w-0 flex-1">
          <h2
            style={nameFit(player.name)}
            className="display text-[min(1.875rem,var(--name-fit))] lg:text-[min(3.75rem,8dvh,var(--name-fit))] xl:text-[min(4.5rem,8dvh,var(--name-fit))]"
          >
            {player.name}
          </h2>
          {player.role && <p className="mt-2 text-lg text-white/90 lg:mt-3 lg:text-2xl tv:text-4xl">{player.role}</p>}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center py-7 lg:py-[min(1.5rem,2dvh)]">
        <p className="text-lg text-white/90 lg:text-2xl tv:text-4xl">
          {ticker.leadingTeam ? 'Current bid' : 'No bids yet, opens at'}
        </p>
        <p
          key={ticker.currentBid ?? 'none'}
          style={figureFit(amount)}
          className={cn(
            'figure animate-bid-pop text-[calc(clamp(6rem,33vw,9rem)*var(--fit))] font-black! proportional-nums! lg:mt-2 lg:text-[calc(clamp(8rem,min(17vw,30dvh),20rem)*var(--fit))] lg:leading-[0.9]!',
            ticker.currentBid !== null && 'text-ball',
          )}
        >
          {amount}
        </p>
        <div className="mt-4 flex min-h-14 items-center gap-3 lg:mt-[min(1.5rem,2dvh)] lg:min-h-[min(5rem,10dvh)] lg:gap-5">
          {ticker.leadingTeam && (
            <>
              <TeamBib
                name={ticker.leadingTeam.name}
                size="lg"
                className="lg:size-[min(5rem,10dvh)] lg:pt-2 lg:text-2xl tv:size-[min(6rem,10dvh)] tv:text-3xl"
              />
              <p className="heading min-w-0 text-2xl break-words lg:text-5xl tv:text-6xl">{ticker.leadingTeam.name}</p>
            </>
          )}
        </div>
      </div>

      <CallTrack step={ticker.call ?? 0} size="lg" />
    </section>
  );
}
