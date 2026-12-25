import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** How far the auctioneer has got: 0 open, 1 going once, 2 going twice, 3 sold. */
export type CallStep = 0 | 1 | 2 | 3;

const STEPS = ['Going once', 'Going twice', 'Sold'];

/**
 * The closing call as three boxes that fill in as it goes, on a `court` panel.
 * They fill yellow for the crowd. On the console (`quiet`) they fill white with a
 * tick, because there yellow is the button for the next call.
 */
export function CallTrack({
  step,
  size = 'md',
  quiet = false,
}: {
  step: CallStep;
  size?: 'sm' | 'md' | 'lg';
  quiet?: boolean;
}) {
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
              'flex items-center justify-center gap-1.5 rounded-sm text-center transition-colors duration-200',
              size === 'sm' && 'h-7 text-[0.875rem] font-semibold',
              size === 'md' && 'heading h-10 text-sm sm:text-base',
              size === 'lg' &&
                'heading h-12 text-sm sm:text-lg lg:h-[min(5rem,10dvh)] lg:text-[min(1.875rem,2.2vw)] lg:whitespace-nowrap xl:h-[min(6rem,10dvh)] xl:text-[min(2.25rem,2.5vw)]',
              on ? (quiet ? 'bg-white text-ink' : 'bg-ball text-ink') : 'bg-court-deep text-white/80',
              i === step - 1 && 'animate-bid-pop',
            )}
          >
            {on && quiet && <Check className="size-[1.1em] shrink-0" strokeWidth={3} />}
            {label}
          </li>
        );
      })}
    </ol>
  );
}
