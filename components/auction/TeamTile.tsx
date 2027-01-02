'use client';

import { TeamBib } from '@/components/teams/TeamBib';
import { lineFit } from '@/helpers/fit';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';
import { Kbd } from './Kbd';

/** The big button the auctioneer taps when this team raises its hand. */
export function TeamTile({
  id,
  name,
  playersWon,
  rosterSize,
  maxBid,
  amount,
  leading,
  low,
  captainTaken,
  disabled,
  shortcut,
  onBid,
}: {
  id: string;
  name: string;
  playersWon: number;
  rosterSize: number;
  maxBid: number;
  /** What a tap would bid. */
  amount: number;
  leading: boolean;
  low: boolean;
  /** A captain is up, and this team already has one. */
  captainTaken: boolean;
  disabled: boolean;
  shortcut: string | null;
  onBid: () => void;
}) {
  const full = playersWon >= rosterSize;
  const closed = full || captainTaken;
  const priced = !closed && amount > maxBid;
  const blocked = closed || priced;
  const closedLabel = full ? 'Squad full' : 'Has a captain';

  return (
    <button
      type="button"
      disabled={blocked || disabled}
      onClick={(e) => {
        // Let the keyboard shortcuts take over again after a mouse click.
        if (e.detail > 0) e.currentTarget.blur();
        onBid();
      }}
      className={cn(
        // Sizes below follow the tile, not the screen: nine or more teams make narrow tiles.
        '@container flex min-h-24 flex-col justify-between gap-2 rounded-xl border-2 p-3 text-left transition-[background-color,border-color,transform] duration-150 active:translate-y-px lg:min-h-0 lg:p-4',
        leading
          ? 'border-court bg-court text-white [--bib-edge-colour:#fff] [--bib-edge:2px]'
          : blocked
            ? 'border-transparent bg-surface-2 text-muted-foreground'
            : 'border-input bg-surface hover:border-court hover:bg-court-tint',
      )}
    >
      <span className="flex w-full items-start gap-2.5 lg:@min-[14rem]:gap-3.5">
        <TeamBib
          id={id}
          name={name}
          className={cn(
            'lg:@min-[14rem]:size-14 lg:@min-[14rem]:rounded-lg lg:@min-[14rem]:pt-1.5 lg:@min-[14rem]:text-lg',
            blocked && !leading && 'grayscale',
          )}
        />
        <span
          style={lineFit(name)}
          className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold wrap-break-word lg:@min-[14rem]:pt-1 lg:@min-[14rem]:text-xl lg:@min-[14rem]:leading-tight"
        >
          {name}
        </span>
        {shortcut && <Kbd className={cn(leading && 'border-white/50 text-white')}>{shortcut}</Kbd>}
      </span>
      {/* Narrow tiles put the limits on their own line, so a five-figure bid still fits. */}
      <span className="flex w-full flex-col gap-1 @min-[14rem]:flex-row @min-[14rem]:items-end @min-[14rem]:justify-between">
        {leading || closed ? (
          <span className="heading text-xl lg:@min-[14rem]:text-3xl">{leading ? 'Leading' : closedLabel}</span>
        ) : (
          <span
            className={cn(
              'flex items-baseline gap-1.5 leading-none lg:@min-[14rem]:flex-col lg:@min-[14rem]:gap-0.5',
              !priced && 'text-court',
            )}
          >
            <span className="font-semibold lg:@min-[14rem]:text-lg">Bid </span>
            <span className="figure font-black! text-[1.75rem] lg:@min-[14rem]:text-5xl">{formatAmount(amount)}</span>
          </span>
        )}
        <span
          className={cn(
            'flex justify-between gap-2 text-[0.875rem] leading-[1.3] tabular-nums @min-[14rem]:flex-col @min-[14rem]:gap-0 @min-[14rem]:text-right lg:@min-[14rem]:text-lg',
            leading ? 'text-white' : 'text-muted-foreground',
          )}
        >
          {!closed && (
            <span
              className={cn(
                !leading &&
                  (priced ? 'font-semibold text-destructive' : low ? 'font-semibold text-warning' : undefined),
              )}
            >
              Max {formatAmount(maxBid)}
            </span>
          )}
          <span>
            {playersWon}/{rosterSize}
            <span className="sr-only @min-[14rem]:not-sr-only"> players</span>
          </span>
        </span>
      </span>
    </button>
  );
}
