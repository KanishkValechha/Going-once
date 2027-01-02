'use client';

import type { ReactNode } from 'react';
import { CentreGap } from '@/components/brand/CourtLines';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { Band } from '@/components/shell/Band';
import { Button } from '@/components/ui/button';
import { describe, type SelectMatch } from '@/components/matches/MatchCard';
import { battingSide, setsWon, type SetScore } from '@/convex/lib/scoring';
import { chaseLine, matchLabel, sideName, sideOnTop, sideScore, type Match, type Side } from '@/helpers/matches';
import { lineFit, nameFit } from '@/helpers/fit';
import { cn } from '@/lib/utils';

/**
 * How much room the score gets. `board` fills a wide screen with one match.
 * `page` is one match across an organizer's page. `several` is for two or three at once,
 * and `many` for four or more.
 */
type Size = 'board' | 'page' | 'several' | 'many';
const isSeveral = (size: Size) => size === 'several' || size === 'many';

/** Columns for each number of matches. More than three wrap on a laptop, and more than four on a projector. */
const COLUMNS: Record<number, string> = {
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-2 tv:grid-cols-4',
};
const MANY_COLUMNS = 'lg:grid-cols-2 tv:grid-cols-3';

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
  const size: Size = live.length > 3 ? 'many' : live.length > 1 ? 'several' : stage ? 'board' : 'page';
  return (
    <Band
      // Scores and champions run to both edges, so there is no clear corner for the court lines.
      art={on ? (size === 'board' ? 'centre' : 'none') : stage && children ? 'none' : 'lines'}
      className={cn('flex flex-col', on && isSeveral(size) ? 'gap-4' : 'gap-6', on && !stage && 'lg:gap-8', className)}
    >
      {/* On the public page the header has the name whenever a score or a champion fills the band. */}
      <div
        className={cn(
          stage && '@container',
          stage && (on || children) && 'lg:hidden',
          // The score takes the width, so the title and the count share a line above it.
          !stage && on && 'lg:flex lg:items-baseline lg:justify-between lg:gap-10',
        )}
      >
        <h1
          className={cn(
            'display',
            !stage
              ? 'text-4xl sm:text-6xl'
              : on
                ? 'text-[min(1.625rem,var(--name-fit))] sm:text-[min(3.75rem,var(--name-fit))]'
                : 'text-[min(2.125rem,var(--name-fit))] sm:text-[min(3.75rem,var(--name-fit))]',
          )}
          style={stage ? nameFit(title) : undefined}
        >
          {title}
        </h1>
        {/* Two or three scores need the line more than the count does. More than that run off a phone, so it says how many. */}
        <p className={cn('mt-2 text-lg text-white/90 sm:mt-3', stage && size === 'several' && 'hidden')}>
          {stage && size === 'many' ? `${live.length} matches on now.` : detail}
        </p>
      </div>
      {on && (
        <section aria-label="On now">
          <div
            className={cn(
              isSeveral(size) && [
                'max-lg:divide-y max-lg:divide-white/40 lg:grid',
                COLUMNS[live.length] ?? MANY_COLUMNS,
                // The outer edges hang past the page, which leaves every match the same width inside.
                // Clipping hides the rule on the left of each row's first match.
                size === 'many' ? 'lg:-mx-8' : 'lg:-mx-8 tv:-mx-14',
                'lg:overflow-x-clip',
              ],
            )}
          >
            {live.map((m, i) => (
              <LiveScore
                key={m._id}
                match={m}
                matches={matches}
                onSelect={onSelect}
                size={size}
                className={cn(
                  size === 'many' && i > 1 && 'lg:pt-10',
                  size === 'many' && (live.length === 4 || i === 2) && 'tv:pt-0',
                )}
              />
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
  className,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
  size: Size;
  className?: string;
}) {
  const board = size === 'board';
  const several = isSeveral(size);
  // One match: a team on each side, with the sets between them from `lg` up.
  const single = !several;
  const set = match.sets?.length;
  const finished = match.sets?.slice(0, -1) ?? [];
  const label = [matchLabel(match, matches), set && `set ${set}`].filter(Boolean).join(', ');
  const heading = (className: string) => (
    <p className={cn('flex items-center gap-2.5 font-semibold text-white/90', className)}>
      <LiveBadge onCourt className={cn(size !== 'page' && 'tv:px-3 tv:py-1 tv:text-2xl')} /> {label}
    </p>
  );
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-4',
        single && 'lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-12',
        several && [
          'py-5 first:pt-0 last:pb-0',
          // Six shared rows, so names, digits and buttons line up from match to match.
          'lg:-ml-0.5 lg:row-span-6 lg:grid-rows-subgrid lg:border-l-2 lg:border-white/40 lg:px-8 lg:py-0',
          size === 'several' && 'tv:px-14',
        ],
        className,
      )}
    >
      {heading(
        cn(
          'col-span-2 row-start-1 mb-3 lg:mb-4',
          single && 'lg:hidden',
          several && 'lg:justify-center tv:mb-6 tv:text-3xl',
        ),
      )}
      <LiveSide match={match} side="A" matches={matches} size={size} />
      <LiveSide match={match} side="B" matches={matches} size={size} />
      <div
        className={cn(
          'relative col-span-2 row-start-5',
          single &&
            'lg:col-span-1 lg:col-start-2 lg:row-span-3 lg:row-start-2 lg:flex lg:flex-col lg:items-center lg:gap-5 lg:self-center lg:text-center',
        )}
      >
        {board && <CentreGap />}
        {single && heading(cn('max-lg:hidden lg:text-xl', board && 'tv:text-3xl'))}
        {match.cricket && (
          <p
            className={cn(
              'mt-4 text-lg font-semibold',
              // On a phone it sits under the team it is about.
              battingSide(match.cricket) === 'B' && 'max-lg:text-right',
              single && 'lg:mt-0 lg:text-2xl xl:text-3xl',
              board && 'tv:text-5xl',
              several && 'lg:text-center tv:text-3xl',
            )}
          >
            {chaseLine(match.cricket)}
          </p>
        )}
        {finished.length > 0 && <FinishedSets sets={finished} size={size} />}
      </div>
      {onSelect && (
        <Button
          variant="secondary"
          size="lg"
          aria-label={`Update score: ${describe(match, matches)}`}
          onClick={() => onSelect(match)}
          className={cn(
            'col-span-2 row-start-6 mt-5 border-transparent',
            single && 'sm:justify-self-start lg:col-span-3 lg:justify-self-center',
          )}
        >
          Update score
        </Button>
      )}
    </div>
  );
}

/**
 * Sets won so far, then each finished set. Every number stays on its own team's
 * side. With several matches on, phones and projectors only show the sets won,
 * so what is below them stays on the screen.
 */
function FinishedSets({ sets, size }: { sets: SetScore[]; size: Size }) {
  const board = size === 'board';
  const several = isSeveral(size);
  const single = !several;
  const rows = [{ label: 'Sets won', ...setsWon(sets) }, ...sets.map((s, i) => ({ label: `Set ${i + 1}`, ...s }))];
  const cell = (won: boolean) => cn('figure', won ? 'font-black!' : 'font-medium! text-white/80');
  return (
    <ul
      className={cn(
        'w-full divide-y divide-white/25',
        single ? 'mt-5 lg:mt-0' : 'mt-1.5 max-lg:divide-y-0 lg:mt-5 tv:divide-y-0',
      )}
    >
      {rows.map((s, i) => (
        <li
          key={s.label}
          className={cn(
            'grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-2 text-2xl',
            single && 'lg:gap-7 lg:text-3xl',
            board && 'lg:py-2.5 lg:text-4xl tv:gap-10 tv:py-3 tv:text-6xl',
            // The same two columns as the digits, so each number sits right under its team's.
            several && 'lg:relative lg:grid-cols-2 lg:text-center tv:py-3 tv:text-4xl',
            several && ['max-lg:py-1', i > 0 && 'max-lg:hidden tv:hidden'],
          )}
        >
          <span className={cell(s.a > s.b)}>{s.a}</span>
          <span
            className={cn(
              'text-base text-white/90',
              single && 'lg:text-lg',
              board && 'tv:text-3xl',
              several && 'lg:absolute lg:inset-x-0 tv:text-2xl',
            )}
          >
            {s.label}
          </span>
          <span className={cn(cell(s.b > s.a), !several && 'text-right', several && 'max-lg:text-right')}>{s.b}</span>
        </li>
      ))}
    </ul>
  );
}

/** Longer scores get smaller digits, so 142/6 fits half a phone. Short, middling, long. */
const DIGITS: Record<Size, [string, string, string]> = {
  board: [
    'text-[6.5rem] sm:text-[9rem] lg:text-[13rem] tv:text-[19rem]',
    'text-[min(5.25rem,20vw)] sm:text-[9rem] lg:text-[min(12rem,15vw)] tv:text-[17rem]',
    'text-[min(4rem,15.5vw)] sm:text-[min(8rem,15vw)] lg:text-[min(8rem,10vw)] tv:text-[12rem]',
  ],
  page: [
    'text-[6.5rem] sm:text-[9rem] lg:text-[11rem]',
    'text-[min(5.25rem,20vw)] sm:text-[9rem] lg:text-[10rem]',
    'text-[min(4rem,15.5vw)] sm:text-[min(8rem,15vw)] lg:text-[min(7rem,10vw)]',
  ],
  several: [
    'text-[4.5rem] lg:text-[min(6.5rem,8.5vw)] tv:text-[12rem]',
    'text-[4.25rem] lg:text-[min(5rem,6.4vw)] tv:text-[8.5rem]',
    'text-[min(3.75rem,15vw)] lg:text-[min(3rem,3.9vw)] tv:text-[min(5.25rem,4.2vw)]',
  ],
  many: [
    'text-[4.5rem] lg:text-[6.5rem] tv:text-[min(9rem,7.5vw)]',
    'text-[4.25rem] lg:text-[5rem] tv:text-[min(6rem,5vw)]',
    'text-[min(3.75rem,15vw)] lg:text-[min(4rem,6vw)] tv:text-[min(4rem,3.3vw)]',
  ],
};
const digitsFor = (text: string, size: Size) => DIGITS[size][text.length <= 2 ? 0 : text.length === 3 ? 1 : 2];

/** A team's name, digits and small print, each in the row it shares with the other side. */
function LiveSide({ match, side, matches, size }: { match: Match; side: Side; matches: Match[]; size: Size }) {
  const score = sideScore(match, side);
  const other = sideScore(match, side === 'A' ? 'B' : 'A');
  const name = sideName(match, side, matches);
  const longest = score.main.length >= other.main.length ? score.main : other.main;
  const board = size === 'board';
  const several = isSeveral(size);
  const single = !several;
  const right = side === 'B';
  const batting = !!match.cricket && battingSide(match.cricket) === side;
  const note = [batting && 'Batting', score.note].filter(Boolean).join(', ');
  const place = cn(
    right ? 'col-start-2 justify-self-end text-right' : 'col-start-1 justify-self-start',
    right && single && 'lg:col-start-3',
    // Two or three matches in a row: each pair closes up around its own middle.
    several && 'lg:justify-self-center lg:text-center',
  );
  return (
    <>
      <p
        className={cn(
          'row-start-2 flex max-w-full min-w-0 items-center gap-2 self-center sm:gap-3',
          right && 'flex-row-reverse',
          several && 'lg:flex-col lg:gap-2 lg:self-start',
          // Interrupts the court lines, however long the name is.
          board && ['lg:bg-court lg:py-1 tv:gap-5', right ? 'lg:pl-6' : 'lg:pr-6'],
          place,
        )}
      >
        <TeamBib
          id={side === 'A' ? match.teamAId : match.teamBId}
          name={name}
          size="sm"
          className={cn(
            'sm:size-10 sm:text-sm',
            board && 'lg:size-14 lg:rounded-lg lg:pt-1.5 lg:text-lg tv:size-20 tv:rounded-xl tv:pt-2 tv:text-2xl',
            several && 'tv:size-16 tv:rounded-lg tv:pt-1.5 tv:text-xl',
          )}
        />
        <span
          style={lineFit(name)}
          className={cn(
            'line-clamp-2 min-w-0 text-[1.0625rem] leading-tight font-bold wrap-break-word sm:text-2xl',
            several && ['lg:text-lg', size === 'many' ? 'tv:text-2xl' : 'tv:text-[2rem]'],
            single && 'lg:heading lg:text-2xl',
            board && 'lg:text-3xl tv:text-[3.25rem]',
          )}
        >
          {name}
        </span>
      </p>
      <p
        key={score.main}
        className={cn(
          'figure row-start-3 mt-3 animate-bid-pop leading-[0.85]! font-black!',
          right ? 'origin-right' : 'origin-left',
          several && 'mt-2 lg:mt-3 lg:origin-center',
          single && 'lg:mt-6',
          digitsFor(longest, size),
          sideOnTop(match) === side && 'text-ball',
          place,
        )}
      >
        {score.main}
      </p>
      {note && (
        <p
          className={cn(
            'row-start-4 mt-3 font-semibold tabular-nums',
            single && 'lg:mt-5 lg:text-2xl',
            board && 'tv:text-4xl',
            several && 'tv:text-2xl',
            place,
          )}
        >
          {note}
        </p>
      )}
    </>
  );
}
