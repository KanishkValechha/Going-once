'use client';

import { TeamBib } from '@/components/teams/TeamBib';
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
  disabled: boolean;
  shortcut: string | null;
  onBid: () => void;
}) {
  const full = playersWon >= rosterSize;
  const priced = !full && amount > maxBid;
  const blocked = full || priced;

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
          ? 'border-court bg-court text-white'
          : blocked
            ? 'border-transparent bg-surface-2 text-muted-foreground'
            : 'border-border bg-surface hover:border-court hover:bg-court-tint',
      )}
    >
      <span className="flex w-full items-start gap-2.5 lg:@min-[14rem]:gap-3.5">
        <TeamBib
          id={id}
          name={name}
          className={cn(
            'lg:@min-[14rem]:size-14 lg:@min-[14rem]:rounded-lg lg:@min-[14rem]:pt-1.5 lg:@min-[14rem]:text-lg',
            blocked && !leading && 'opacity-45 grayscale',
          )}
        />
        <span className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold wrap-break-word lg:@min-[14rem]:pt-1 lg:@min-[14rem]:text-xl lg:@min-[14rem]:leading-tight">
          {name}
        </span>
        {shortcut && <Kbd className={cn(leading && 'border-white/50 text-white')}>{shortcut}</Kbd>}
      </span>
      <span className="flex w-full items-baseline justify-between gap-2 text-[0.9375rem] lg:@min-[14rem]:text-lg">
        <span
          className={cn(
            'tabular-nums',
            !leading &&
              (priced
                ? 'font-semibold text-destructive'
                : low && !full
                  ? 'font-semibold text-warning'
                  : 'text-muted-foreground'),
          )}
        >
          {leading ? 'Leading' : full ? 'Squad full' : `Max ${formatAmount(maxBid)}`}
        </span>
        <span className={cn('tabular-nums', leading ? 'text-white/85' : 'text-muted-foreground')}>
          <span className="sr-only">Players: </span>
          {playersWon}/{rosterSize}
        </span>
      </span>
    </button>
  );
}
