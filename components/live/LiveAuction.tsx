'use client';

import type { FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';
import { CallTrack } from '@/components/auction/CallTrack';
import { ResultStamp } from '@/components/auction/ResultStamp';
import { Shirt } from '@/components/kit/Shirt';
import { LiveSquads, type Board } from '@/components/live/LiveSquads';
import { SponsorBoards } from '@/components/sponsors/SponsorBoards';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { SponsorSheet } from '@/components/sponsors/SponsorSheet';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { figureFit, nameFit, nameWidth } from '@/helpers/fit';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';

type Ticker = FunctionReturnType<typeof api.auction.liveTicker>;

/**
 * The auction as the room sees it: one column on a phone, and a stage with the
 * squads alongside on a projector or TV.
 */
export function LiveAuction({ ticker, board }: { ticker: Ticker; board: Board }) {
  // Between players the sponsors get the stage itself.
  const between = ticker.phase === 'idle' || ticker.phase === 'invalid';
  const hasBoards = useSponsors().length > 0 && !between;
  return (
    <main
      className={cn(
        'grid flex-1 -mt-(--header) lg:bg-court max-lg:content-start lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:grid-cols-[minmax(0,1fr)_34rem] tv:grid-cols-[minmax(0,1fr)_42rem]',
        // The title sponsor's tab stands on the boards, so the stage leaves room for it under the call.
        hasBoards &&
          '[--stage-bottom:2.5rem] lg:[--sponsors:min(9.5rem,14dvh)] lg:[--stage-top:min(1.5rem,5dvh-1.625rem)]',
      )}
    >
      {/* From `lg` up it stays the height of the window, however long the list of squads beside it gets. */}
      <div className="lg:sticky lg:top-0 lg:h-[calc(100dvh-var(--sponsors,0px))] lg:self-start lg:[container-type:size]">
        <Stage ticker={ticker} />
      </div>
      <SponsorBoards
        className={cn('lg:sticky lg:bottom-0 lg:z-10 lg:col-span-2 lg:row-start-2', between && 'lg:hidden')}
      />
      <section className="bg-background px-4 py-6 sm:px-6 lg:mt-(--header) lg:px-8">
        <div className="tv:[zoom:1.4]">
          <h2 className="heading mb-3 text-2xl">Squads</h2>
          <LiveSquads board={board} stage />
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

// Sizes in `cqh` are shares of the stage, so all of it still fits when the sponsors' boards take some of the window.
const STAGE =
  'court lg:h-full flex flex-col px-4 pt-[calc(var(--header)+0.75rem)] pb-[var(--stage-bottom,2rem)] sm:px-6 sm:pb-[var(--stage-bottom,2.5rem)] lg:px-10 lg:pt-[calc(var(--header)+var(--stage-top,1.5rem))]';
/** Between the name in the header and the squads. */
const COLLAR = 'lg:left-[64%]';

function Stage({ ticker }: { ticker: Ticker }) {
  if (ticker.phase === 'idle' || ticker.phase === 'invalid') {
    return (
      <section className={`${STAGE} min-h-80 items-center justify-center gap-5 text-center`}>
        <Shirt collar={COLLAR} />
        <h2 className="display text-4xl lg:text-7xl">Next player soon</h2>
        <p className="max-w-md text-lg text-white/85 lg:max-w-2xl lg:text-2xl">
          Bids show up here the moment they’re called.
        </p>
        <SponsorSheet className="mt-[2cqh] rounded-2xl px-[2em] py-[1.25em] text-[min(1.75rem,2.3cqh,2.4cqw)] max-lg:hidden" />
      </section>
    );
  }

  const { player } = ticker;

  if (ticker.phase === 'result') {
    const long = nameWidth(player.name) > 10.5;
    const buyer = ticker.soldTeam?.name ?? '';
    return (
      <section
        className={`${STAGE} items-center justify-center gap-7 text-center max-lg:pt-[calc(var(--header)+2.5rem)] max-lg:pb-10 lg:gap-[min(2rem,3.5cqh)]`}
      >
        <Shirt collar={COLLAR} />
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
              'display text-[min(2.25rem,var(--name-fit))] lg:text-[min(3.75rem,7cqh,var(--name-fit))] tv:text-left tv:text-[min(6rem,9cqh,calc(var(--name-fit)-1rem))]',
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
              ? 'text-7xl lg:text-[min(8rem,14cqh)] tv:text-[min(12rem,17.5cqh)]'
              : 'text-[clamp(2.5rem,13.5vw,4.5rem)] lg:text-8xl 2xl:text-9xl tv:text-[min(11rem,17.5cqh)]'
          }
        />
        {ticker.sold && (
          <div className="@container flex w-full flex-col items-center gap-4 lg:gap-6">
            <p
              style={figureFit(formatAmount(ticker.soldPrice))}
              className="figure text-[calc(6rem*var(--fit))] leading-[0.85]! font-black! lg:text-[calc(clamp(8rem,24cqh,16rem)*var(--fit))] tv:text-[calc(min(17rem,25cqh)*var(--fit))]"
            >
              {formatAmount(ticker.soldPrice)}
            </p>
            <p className="flex items-center justify-center gap-3 lg:gap-4 tv:gap-6">
              <TeamBib
                name={ticker.soldTeam?.name}
                size="lg"
                className="lg:size-20 lg:rounded-xl lg:pt-2 lg:text-2xl tv:size-[min(6rem,10cqh)] tv:rounded-2xl tv:pt-3 tv:text-3xl"
              />
              {/* The bib takes about a seventh of the row. The name shrinks a little to stay on one line in the rest. */}
              <span
                style={nameFit(buyer)}
                className="heading text-left text-[min(1.5rem,calc(var(--name-fit)*0.8))] lg:text-[min(3rem,calc(var(--name-fit)*0.8),max(2rem,calc(var(--line-fit)*0.85)))] tv:text-[min(4.5rem,7.5cqh,calc(var(--name-fit)*0.85),max(2.75rem,calc(var(--line-fit)*0.85)))]"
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
      <Shirt collar={COLLAR} />
      <div className="flex items-center gap-4 lg:gap-7">
        <AvatarImage
          src={player.imageUrl}
          name={player.name}
          className="size-20 rounded-xl text-3xl lg:size-[min(10rem,16cqh)] lg:text-6xl"
        />
        <div className="@container min-w-0 flex-1">
          <h2
            style={nameFit(player.name)}
            className="display text-[min(1.875rem,var(--name-fit))] lg:text-[min(3.75rem,8cqh,var(--name-fit))] xl:text-[min(4.5rem,8cqh,var(--name-fit))]"
          >
            {player.name}
          </h2>
          {player.role && <p className="mt-2 text-lg text-white/90 lg:mt-3 lg:text-2xl tv:text-4xl">{player.role}</p>}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center py-7 lg:py-[min(1.5rem,2cqh)]">
        <p className="text-lg text-white/90 lg:text-2xl tv:text-4xl">
          {ticker.leadingTeam ? 'Current bid' : 'No bids yet, opens at'}
        </p>
        <p
          key={ticker.currentBid ?? 'none'}
          style={figureFit(amount)}
          className={cn(
            'figure animate-bid-pop text-[calc(clamp(6rem,33vw,9rem)*var(--fit))] font-black! proportional-nums! lg:mt-2 lg:text-[calc(clamp(8rem,min(17vw,30cqh),20rem)*var(--fit))] lg:leading-[0.9]!',
            ticker.currentBid !== null && 'text-ball',
          )}
        >
          {amount}
        </p>
        <div className="mt-4 flex min-h-14 items-center gap-3 lg:mt-[min(1.5rem,2cqh)] lg:min-h-[min(5rem,10cqh)] lg:gap-5">
          {ticker.leadingTeam && (
            <>
              <TeamBib
                name={ticker.leadingTeam.name}
                size="lg"
                className="lg:size-[min(5rem,10cqh)] lg:pt-2 lg:text-2xl tv:size-[min(6rem,10cqh)] tv:text-3xl"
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
