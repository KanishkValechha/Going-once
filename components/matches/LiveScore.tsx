'use client';

import type { ReactNode } from 'react';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { Band } from '@/components/shell/Band';
import { Button } from '@/components/ui/button';
import { describe, type SelectMatch } from '@/components/matches/MatchCard';
import { battingSide, type SetScore } from '@/convex/lib/scoring';
import { chaseLine, matchLabel, sideName, sideOnTop, sideScore, type Match, type Side } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * How much room the score gets. `board` fills a projector with one match.
 * `beside` shares the row with a page title. `several` is for two or three at once.
 */
type Size = 'board' | 'beside' | 'several';

/**
 * The blue top of a match day: its title, and every match being played.
 * `stage` is for the public page, where the score takes over on a wide screen
 * and the title moves up into the header.
 */
export function MatchBand({
  title,
  detail,
  matches,
  onSelect,
  stage = false,
  className,
  children,
}: {
  title: string;
  detail: ReactNode;
  matches: Match[];
  onSelect?: SelectMatch;
  stage?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const live = matches.filter((m) => m.isLive);
  const on = live.length > 0;
  const size: Size = live.length > 1 ? 'several' : stage ? 'board' : 'beside';
  return (
    <Band
      // Scores run to both edges, so there is no clear corner left for the court lines.
      art={on ? 'none' : 'lines'}
      artClassName={stage ? 'max-lg:hidden' : undefined}
      className={cn(
        'flex flex-col gap-6',
        on && size === 'beside' && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start lg:gap-16',
        className,
      )}
    >
      <div className={cn(on && stage && 'lg:hidden')}>
        <h1 className={cn('display sm:text-6xl', on && stage ? 'text-[1.625rem]' : 'text-[2.125rem]')}>{title}</h1>
        <p className="mt-2 text-lg text-white/90 sm:mt-3">{detail}</p>
      </div>
      {on && (
        <section aria-label="On now">
          <div
            className={cn(
              size === 'several' &&
                'grid divide-y divide-white/30 lg:auto-cols-fr lg:grid-flow-col lg:divide-y-0 lg:gap-x-12 tv:gap-x-24',
            )}
          >
            {live.map((m) => (
              <LiveScore key={m._id} match={m} matches={matches} onSelect={onSelect} size={size} />
            ))}
          </div>
          <p className="sr-only" aria-live="polite" aria-atomic>
            {live.map((m) => describe(m, matches)).join('. ')}
          </p>
        </section>
      )}
      {children}
    </Band>
  );
}

/** One match in play: two names over two huge numbers, the one in front in yellow. */
function LiveScore({
  match,
  matches,
  onSelect,
  size,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
  size: Size;
}) {
  const board = size === 'board';
  const set = match.sets?.length;
  const label = [matchLabel(match, matches), set && `set ${set}`].filter(Boolean).join(', ');
  const heading = (className: string) => (
    <p className={cn('flex items-center gap-2.5 font-semibold text-white/90', className)}>
      <LiveBadge onCourt className={cn(board && 'tv:px-3 tv:py-1 tv:text-2xl')} /> {label}
    </p>
  );
  return (
    <div className={cn(size === 'several' && 'py-6 first:pt-0 last:pb-0 lg:py-0')}>
      {heading(cn('mb-4', board && 'lg:hidden'))}
      <div
        className={cn(
          'grid grid-cols-2 items-end gap-x-4 gap-y-5',
          board && 'lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-12',
        )}
      >
        <LiveSide match={match} side="A" matches={matches} size={size} />
        <LiveSide match={match} side="B" matches={matches} size={size} />
        <div
          className={cn(
            'col-span-2',
            board &&
              'lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:items-center lg:gap-6 lg:self-center lg:text-center',
          )}
        >
          {board && heading('max-lg:hidden lg:text-xl tv:text-3xl')}
          {match.cricket && (
            <p className={cn('text-lg font-semibold', board && 'lg:text-3xl tv:text-5xl')}>
              {chaseLine(match.cricket)}
            </p>
          )}
          {match.sets && match.sets.length > 1 && <FinishedSets sets={match.sets.slice(0, -1)} board={board} />}
        </div>
      </div>
      {onSelect && (
        <Button
          variant="secondary"
          size="lg"
          aria-label={`Update score: ${describe(match, matches)}`}
          onClick={() => onSelect(match)}
          className="mt-5 w-full border-transparent sm:w-auto"
        >
          Update score
        </Button>
      )}
    </div>
  );
}

/** Earlier sets, each number under the team that scored it, with the winner's in bold. */
function FinishedSets({ sets, board }: { sets: SetScore[]; board: boolean }) {
  const cell = (won: boolean) => cn('figure', won ? 'font-black!' : 'text-white/80');
  return (
    <ol className={cn('w-full divide-y divide-white/25 border-t border-white/25', board && 'lg:border-t-0')}>
      {sets.map((s, i) => (
        <li
          key={i}
          className={cn(
            'grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-2 text-2xl',
            board && 'lg:py-3 lg:text-4xl tv:gap-10 tv:py-4 tv:text-6xl',
          )}
        >
          <span className={cell(s.a > s.b)}>{s.a}</span>
          <span className={cn('text-base text-white/90', board && 'lg:text-lg tv:text-3xl')}>Set {i + 1}</span>
          <span className={cn(cell(s.b > s.a), 'text-right')}>{s.b}</span>
        </li>
      ))}
    </ol>
  );
}

/** Longer scores get smaller digits, so 142/6 fits half a phone. Short, middling, long. */
const DIGITS: Record<Size, [string, string, string]> = {
  board: [
    'text-[6.5rem] sm:text-[9rem] lg:text-[13rem] tv:text-[21rem]',
    'text-[5.25rem] sm:text-[9rem] lg:text-[12rem] tv:text-[18rem]',
    'text-[4rem] sm:text-[8rem] lg:text-[8rem] tv:text-[12rem]',
  ],
  beside: [
    'text-[6.5rem] sm:text-[9rem]',
    'text-[5.25rem] sm:text-[9rem]',
    'text-[4rem] sm:text-[8rem] lg:text-[6.5rem]',
  ],
  several: [
    'text-[5rem] lg:text-[7rem] tv:text-[11rem]',
    'text-[4.5rem] lg:text-[6rem] tv:text-[9rem]',
    'text-[3.75rem] lg:text-[4.5rem] tv:text-[6rem]',
  ],
};
const digitsFor = (text: string, size: Size) => DIGITS[size][text.length <= 2 ? 0 : text.length === 3 ? 1 : 2];

function LiveSide({ match, side, matches, size }: { match: Match; side: Side; matches: Match[]; size: Size }) {
  const score = sideScore(match, side);
  const other = sideScore(match, side === 'A' ? 'B' : 'A');
  const name = sideName(match, side, matches);
  const longest = score.main.length >= other.main.length ? score.main : other.main;
  const board = size === 'board';
  const right = side === 'B';
  const batting = !!match.cricket && battingSide(match.cricket) === side;
  const note = [batting && 'Batting', score.note].filter(Boolean).join(', ');
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-3',
        right && 'items-end text-right',
        board && 'lg:gap-6',
        right && board && 'lg:col-start-3',
      )}
    >
      <p
        className={cn('flex max-w-full items-center gap-2 sm:gap-3', right && 'flex-row-reverse', board && 'tv:gap-6')}
      >
        <TeamBib
          id={side === 'A' ? match.teamAId : match.teamBId}
          name={name}
          size="sm"
          className={cn(
            'sm:size-10 sm:text-sm',
            board && 'lg:size-14 lg:rounded-lg lg:pt-1.5 lg:text-lg tv:size-24 tv:rounded-2xl tv:pt-3 tv:text-3xl',
          )}
        />
        <span
          className={cn(
            'line-clamp-2 min-w-0 text-[1.0625rem] leading-tight font-bold wrap-break-word sm:text-2xl',
            size === 'several' && 'lg:text-lg tv:text-2xl',
            board && 'lg:heading lg:text-3xl tv:text-6xl',
          )}
        >
          {name}
        </span>
      </p>
      <p
        key={score.main}
        className={cn(
          'figure animate-bid-pop leading-[0.85]! font-black!',
          right ? 'origin-right' : 'origin-left',
          digitsFor(longest, size),
          sideOnTop(match) === side && 'text-ball',
        )}
      >
        {score.main}
      </p>
      {note && <p className={cn('mt-1 font-semibold tabular-nums', board && 'lg:text-2xl tv:text-4xl')}>{note}</p>}
    </div>
  );
}
