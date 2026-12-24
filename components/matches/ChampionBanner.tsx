'use client';

import { TileLines } from '@/components/brand/CourtLines';
import { LogoOne } from '@/components/brand/Logo';
import { TeamBib } from '@/components/teams/TeamBib';
import { nameFit } from '@/helpers/fit';
import type { Champion } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * The final result, for a blue panel. The one celebration in the app, built
 * around the 1. `stage` fills a wide screen, with the score on the far side.
 */
export function ChampionBanner({ id, name, how, detail, figure, stage = false }: Champion & { stage?: boolean }) {
  const long = name.length > 12;
  const score = figure.main + (figure.against ?? '');
  return (
    <div className="flex animate-rise items-stretch gap-4 sm:gap-7 tv:gap-12">
      <span
        className={cn(
          'relative isolate flex w-[4.75rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ball text-ink sm:w-40 sm:rounded-3xl',
          stage && 'lg:w-56 tv:w-80 tv:rounded-[2.5rem]',
        )}
      >
        <TileLines />
        <LogoOne className={cn('h-14 sm:h-28', stage && 'lg:h-40 tv:h-60')} />
      </span>
      <div className={cn('@container min-w-0 flex-1 py-0.5 sm:py-2', stage && 'lg:self-center lg:py-6')}>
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
          style={nameFit(name)}
          className={cn(
            'display mt-2 text-[min(2.125rem,var(--name-fit))] text-ball sm:text-[min(4.5rem,var(--name-fit))]',
            stage && 'lg:mt-4 tv:mt-6',
            stage &&
              (long
                ? // One line on a shorter window, which leaves room for the bracket underneath.
                  'tv:text-[min(7.5rem,10dvh,var(--name-fit))] tv:[@media(max-height:1000px)]:text-[min(7.5rem,var(--name-fit),max(4.5rem,var(--line-fit)))]'
                : 'lg:text-[min(6rem,var(--name-fit))] tv:text-[min(9rem,var(--name-fit))]'),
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
          {stage ? (
            <>
              <span className="lg:hidden">{how.full}</span>
              <span className="max-lg:hidden">{how.short}</span>
            </>
          ) : (
            how.full
          )}
        </p>
        {detail && <p className={cn('mt-1 text-white/90 tabular-nums sm:text-xl', stage && 'lg:hidden')}>{detail}</p>}
      </div>
      {stage && (
        <div className="flex shrink-0 flex-col items-end justify-center text-right max-lg:hidden">
          <p className="text-2xl font-semibold text-white/90 tv:text-4xl">{figure.label}</p>
          <p
            className={cn(
              'figure mt-2 font-black! proportional-nums!',
              score.length > 2 ? 'text-8xl tv:text-[10rem]' : 'text-[9rem] tv:text-[15rem]',
            )}
          >
            {figure.main}
            {figure.against !== undefined && (
              <>
                <span className="mx-[0.12em]">–</span>
                {figure.against}
              </>
            )}
          </p>
          {figure.under && (
            // A five-set final wraps to two lines, so the name keeps its size.
            <p className="mt-3 max-w-[11em] text-2xl font-semibold text-balance tabular-nums tv:mt-5 tv:text-5xl">
              {figure.under}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
