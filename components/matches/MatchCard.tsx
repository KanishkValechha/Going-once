'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { useSport } from '@/components/sport/SportProvider';
import { lineFit } from '@/helpers/fit';
import { matchLabel, scoreNote, sideName, sideOnTop, sideScore, type Match, type Side } from '@/helpers/matches';
import { cn } from '@/lib/utils';

export type SelectMatch = (match: Match) => void;

/** Renders as a button when someone may score the match, plain otherwise. */
function Tappable({
  match,
  label,
  onSelect,
  className,
  children,
}: {
  match: Match;
  label: string;
  onSelect?: SelectMatch;
  className: string;
  children: ReactNode;
}) {
  if (!onSelect) return <div className={className}>{children}</div>;
  return (
    <button type="button" aria-label={label} onClick={() => onSelect(match)} className={cn('text-left', className)}>
      {children}
    </button>
  );
}

/** "Hawks 84/3, 9.2 ov, Royals 112/6", for screen readers. */
export function describe(match: Match, matches: Match[]): string {
  const a = sideName(match, 'A', matches);
  const b = sideName(match, 'B', matches);
  const hasScore = match.isLive || match.status === 'done';
  return hasScore ? `${a} ${sideScore(match, 'A').main}, ${b} ${sideScore(match, 'B').main}` : `${a} against ${b}`;
}

/** Fixture or result, with the teams stacked so long names always fit. */
export function MatchCard({
  match,
  matches,
  onSelect,
  showLabel = true,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
  /** Off where the round is already named above the card. */
  showLabel?: boolean;
}) {
  const decided = !!match.teamAId && !!match.teamBId;
  const done = match.status === 'done';
  const selectable = decided ? onSelect : undefined;
  const action = done ? 'Open result' : match.isLive ? 'Update score' : 'Score this match';
  const note = scoreNote(match, matches, useSport());
  return (
    <Tappable
      match={match}
      label={`${action}: ${describe(match, matches)}`}
      onSelect={selectable}
      className={cn(
        // From the top, so teams line up with the card beside it when only one has a longer note.
        'flex w-full items-start gap-2 rounded-xl border bg-surface px-3 py-2.5',
        selectable ? 'border-input transition-colors hover:border-court' : 'border-border',
      )}
    >
      <span className="min-w-0 flex-1">
        {showLabel && (
          <span className="mb-1.5 block text-[0.9375rem] leading-6 font-semibold text-muted-foreground">
            {matchLabel(match, matches)}
          </span>
        )}
        <CardSide match={match} side="A" matches={matches} />
        <CardSide match={match} side="B" matches={matches} />
        {/* The badge sits down here for the same reason. */}
        {(note || match.isLive) && (
          <span className="mt-1 flex min-h-6 items-start gap-2 text-[0.9375rem] leading-6 text-muted-foreground tabular-nums">
            {match.isLive && <LiveBadge />} {note}
          </span>
        )}
      </span>
      {selectable && <ChevronRight aria-hidden className="size-5 shrink-0 self-center text-muted-foreground" />}
    </Tappable>
  );
}

function CardSide({ match, side, matches }: { match: Match; side: Side; matches: Match[] }) {
  const id = side === 'A' ? match.teamAId : match.teamBId;
  const score = sideScore(match, side);
  const done = match.status === 'done';
  const lost = done && !!match.winnerTeamId && match.winnerTeamId !== id;
  // In cricket the batting side isn't ahead, so neither score is dimmed during play.
  const leader = match.isLive && !match.cricket ? sideOnTop(match) : null;
  const behind = lost || (leader !== null && leader !== side);
  return (
    <span className="flex min-h-10 items-center gap-2.5">
      {id ? (
        <TeamBib id={id} name={sideName(match, side, matches)} size="sm" />
      ) : (
        <span aria-hidden className="size-8 shrink-0 rounded-sm border-2 border-dashed border-border" />
      )}
      <span
        style={lineFit(sideName(match, side, matches))}
        className={cn(
          'line-clamp-2 min-w-0 flex-1 leading-tight font-semibold wrap-break-word lg:text-lg',
          (lost || !id) && 'text-muted-foreground',
          !id && 'font-normal',
        )}
      >
        {sideName(match, side, matches)}
      </span>
      {(done || match.isLive) && (
        <>
          {score.note && (
            <span className="shrink-0 text-[0.9375rem] text-muted-foreground tabular-nums">{score.note}</span>
          )}
          <span className={cn('figure text-2xl font-black!', behind && 'text-muted-foreground')}>{score.main}</span>
        </>
      )}
    </span>
  );
}
