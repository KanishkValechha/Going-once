'use client';

import type { ReactNode } from 'react';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { Band } from '@/components/shell/Band';
import { Button } from '@/components/ui/button';
import { useSport } from '@/components/sport/SportProvider';
import { describe, type SelectMatch } from '@/components/matches/MatchCard';
import { matchLabel, scoreNote, sideName, sideOnTop, sideScore, type Match, type Side } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * The blue top of a match day: its title, and every match being played. With
 * one match on, a wide screen puts the title and the score side by side.
 */
export function MatchBand({
  title,
  detail,
  matches,
  onSelect,
  className,
  children,
}: {
  title: string;
  detail: ReactNode;
  matches: Match[];
  onSelect?: SelectMatch;
  className?: string;
  children?: ReactNode;
}) {
  const live = matches.filter((m) => m.isLive);
  return (
    <Band
      className={cn(
        'flex flex-col gap-6',
        live.length === 1 && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start lg:gap-16',
        className,
      )}
    >
      <div>
        <h1 className="display text-[2.125rem] sm:text-6xl">{title}</h1>
        <p className="mt-2 text-lg text-white/90 sm:mt-3">{detail}</p>
      </div>
      {live.length > 0 && (
        <section aria-label="On now">
          <div
            className={cn('grid gap-x-16', live.length > 1 && 'divide-y divide-white/30 lg:grid-cols-2 lg:divide-y-0')}
          >
            {live.map((m) => (
              <LiveScore key={m._id} match={m} matches={matches} onSelect={onSelect} alone={live.length === 1} />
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
  alone,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
  alone: boolean;
}) {
  const note = scoreNote(match, matches, useSport());
  return (
    <div className={cn('py-5 first:pt-0 last:pb-0', !alone && 'lg:py-0')}>
      <p className="flex items-center gap-2.5 font-semibold text-white/90">
        <LiveBadge onCourt /> {matchLabel(match, matches)}
      </p>
      <div className="mt-4 grid grid-cols-2 items-end gap-4">
        <LiveSide match={match} side="A" matches={matches} alone={alone} />
        <LiveSide match={match} side="B" matches={matches} alone={alone} />
      </div>
      {note && <p className="mt-3 text-lg font-semibold tabular-nums">{note}</p>}
      {onSelect && (
        <Button
          variant="secondary"
          size="lg"
          aria-label={`Update score: ${describe(match, matches)}`}
          onClick={() => onSelect(match)}
          className="mt-4 w-full border-transparent sm:w-auto"
        >
          Update score
        </Button>
      )}
    </div>
  );
}

/** Longer scores get smaller digits, so 142/6 fits half a phone. */
const sizeFor = (text: string, alone: boolean) =>
  text.length <= 2
    ? alone
      ? 'text-[6.5rem] sm:text-[9rem]'
      : 'text-[5rem] lg:text-[7rem]'
    : text.length === 3
      ? alone
        ? 'text-[5.25rem] sm:text-[9rem]'
        : 'text-[4.5rem] lg:text-[6rem]'
      : alone
        ? 'text-[4rem] sm:text-[8rem]'
        : 'text-[3.75rem] lg:text-[5rem]';

function LiveSide({ match, side, matches, alone }: { match: Match; side: Side; matches: Match[]; alone: boolean }) {
  const score = sideScore(match, side);
  const other = sideScore(match, side === 'A' ? 'B' : 'A');
  const name = sideName(match, side, matches);
  const longest = score.main.length >= other.main.length ? score.main : other.main;
  return (
    <div className={cn('flex min-w-0 flex-col gap-3', side === 'B' && 'items-end text-right')}>
      <p className={cn('flex max-w-full items-center gap-2', side === 'B' && 'flex-row-reverse')}>
        <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={name} size="sm" />
        <span className="line-clamp-2 min-w-0 text-[1.0625rem] leading-tight font-bold wrap-anywhere sm:text-2xl">
          {name}
        </span>
      </p>
      <p
        key={score.main}
        className={cn(
          'figure animate-bid-pop leading-[0.85]! font-black!',
          sizeFor(longest, alone),
          sideOnTop(match) === side && 'text-ball',
        )}
      >
        {score.main}
      </p>
      {score.note && <p className="mt-1 text-white/90 tabular-nums">{score.note}</p>}
    </div>
  );
}
