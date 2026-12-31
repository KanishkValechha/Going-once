import { ArrowRight } from 'lucide-react';
import { maxAffordableBid } from '@/convex/lib/budget';
import { nextBid } from '@/convex/lib/increment';
import { formatAmount } from '@/helpers/format';
import { OPENING_BID } from './answers';

const BIDS_SHOWN = 5;

/** The purse, how much of it can go on one player, and how a price climbs. */
export function AuctionPicture({ purse, squad, bidStep }: { purse: number; squad: number; bidStep: number }) {
  const most = maxAffordableBid({ playersWon: 0, remainingBudget: purse }, { rosterSize: squad, minBid: OPENING_BID });
  const others = squad - 1;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col justify-center gap-5 lg:gap-14">
      <section>
        <h3 className="flex items-baseline justify-between gap-3">
          <span className="font-semibold lg:text-xl">One team’s purse</span>
          <span className="figure text-3xl lg:text-6xl">{formatAmount(purse)}</span>
        </h3>
        <div aria-hidden className="mt-2 flex h-7 gap-1 lg:mt-4 lg:h-12">
          <span
            className="min-w-2 rounded-sm bg-white transition-[flex-grow] duration-300"
            style={{ flexGrow: most }}
          />
          {others > 0 && (
            <span
              className="min-w-2 rounded-sm border-2 border-white transition-[flex-grow] duration-300"
              style={{ flexGrow: purse - most }}
            />
          )}
        </div>
        <p className="mt-2 text-[0.9375rem] text-white/90 lg:mt-4 lg:text-lg">
          A team can bid up to <strong className="text-white">{formatAmount(most)}</strong> for its first player.
          {others > 0 &&
            ` The rest is kept back, ${OPENING_BID} for ${others === 1 ? 'the other player' : `each of the other ${others}`} in the squad.`}
        </p>
      </section>
      <section>
        <h3 className="font-semibold lg:text-xl">How the bids climb</h3>
        <ol className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 lg:mt-4 lg:gap-x-3">
          {climb(bidStep, most).map((bid, i) => (
            <li key={i} className="flex items-center gap-1.5 lg:gap-3">
              {i > 0 && <ArrowRight aria-hidden className="size-4 lg:size-5" />}
              <span key={bid} className="figure animate-bid-pop text-2xl lg:text-4xl">
                {formatAmount(bid)}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** The first few bids on one player, as the auction console works them out, up to the most a team can bid. */
function climb(bidStep: number, most: number): number[] {
  const bids = [nextBid(undefined, OPENING_BID, bidStep)];
  while (bids.length < BIDS_SHOWN) bids.push(nextBid(bids[bids.length - 1], OPENING_BID, bidStep));
  return bids.filter((bid) => bid <= most);
}
