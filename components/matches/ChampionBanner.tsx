'use client';

import { LogoOne } from '@/components/brand/Logo';
import { TeamBib } from '@/components/teams/TeamBib';
import type { Champion } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * The final result, for a blue panel. The one celebration in the app, built
 * around the 1. `stage` fills a wide screen, with the score on the far side.
 */
export function ChampionBanner({ id, name, how, detail, figure, stage = false }: Champion & { stage?: boolean }) {
  const long = name.length > 12;
  return (
    <div className="flex animate-rise items-stretch gap-4 sm:gap-7 tv:gap-12">
      <span
        className={cn(
          'flex w-[4.75rem] shrink-0 items-center justify-center rounded-2xl bg-ball text-ink sm:w-40 sm:rounded-3xl',
          stage && 'lg:w-56 tv:w-80 tv:rounded-[2.5rem]',
        )}
      >
        <LogoOne className={cn('h-14 sm:h-28', stage && 'lg:h-40 tv:h-60')} />
      </span>
      <div className={cn('min-w-0 flex-1 py-0.5 sm:py-2', stage && 'lg:self-center lg:py-6')}>
        <p
          className={cn(
            'flex items-center gap-2.5 text-lg font-semibold text-white/90 sm:text-2xl',
            stage && 'lg:gap-4 lg:text-3xl tv:gap-6 tv:text-5xl',
          )}
        >
          <TeamBib
            id={id}
            name={name}
            size="sm"
            className={cn(
              stage && 'lg:size-14 lg:rounded-lg lg:pt-1.5 lg:text-lg tv:size-24 tv:rounded-2xl tv:pt-3 tv:text-3xl',
            )}
          />{' '}
          Champions
        </p>
        <p
          className={cn(
            'display mt-2 text-[2.125rem] break-words text-ball sm:text-7xl',
            stage && 'lg:mt-4 tv:mt-6',
            stage && (long ? 'tv:text-[6.5rem]' : 'lg:text-8xl tv:text-[9rem]'),
          )}
        >
          {name}
        </p>
        <p
          className={cn(
            'mt-2.5 text-lg leading-tight font-semibold sm:mt-4 sm:text-2xl',
            stage && 'tv:mt-6 tv:text-4xl',
          )}
        >
          {how}
        </p>
        {detail && <p className={cn('mt-1 text-white/90 tabular-nums sm:text-xl', stage && 'lg:hidden')}>{detail}</p>}
      </div>
      {stage && (
        // The sentence beside it already says the score.
        <div aria-hidden className="flex shrink-0 flex-col items-end justify-center text-right max-lg:hidden">
          <p className="text-2xl font-semibold text-white/90 tv:text-4xl">{figure.label}</p>
          <p
            className={cn(
              'figure mt-2 font-black! proportional-nums!',
              figure.main.length > 5 ? 'text-7xl tv:text-9xl' : 'text-[9rem] tv:text-[15rem]',
            )}
          >
            {figure.main}
          </p>
          {detail && <p className="mt-3 text-2xl font-semibold tabular-nums tv:mt-5 tv:text-5xl">{detail}</p>}
        </div>
      )}
    </div>
  );
}
