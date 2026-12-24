import { cn } from '@/lib/utils';

/** How far the auctioneer has got: 0 open, 1 going once, 2 going twice, 3 sold. */
export type CallStep = 0 | 1 | 2 | 3;

const STEPS = ['Going once', 'Going twice', 'Sold'];

/**
 * The closing call as three painted boxes that fill in ball yellow. Sits on a
 * `.court` panel, always takes the same space, and is the same on the console
 * and the live screen.
 */
export function CallTrack({ step, size = 'md' }: { step: CallStep; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <ol
      aria-label={step === 0 ? 'Bidding open' : STEPS[step - 1]}
      className={cn('grid grid-cols-3', size === 'sm' ? 'gap-1' : 'gap-2')}
    >
      {STEPS.map((label, i) => {
        const on = i < step;
        return (
          <li
            key={label}
            aria-hidden
            className={cn(
              'flex items-center justify-center rounded-sm text-center transition-colors duration-200',
              size === 'sm' && 'h-6 text-[0.8125rem] font-semibold',
              size === 'md' && 'heading h-10 text-sm sm:text-base',
              size === 'lg' && 'heading h-12 text-sm sm:text-lg lg:h-20 lg:text-3xl xl:h-24 xl:text-4xl',
              on ? 'bg-ball text-ink' : 'bg-court-deep text-white/80',
              i === step - 1 && 'animate-bid-pop',
            )}
          >
            {label}
          </li>
        );
      })}
    </ol>
  );
}
