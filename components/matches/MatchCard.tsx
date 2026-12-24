'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { CourtLines } from '@/components/brand/CourtLines';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { useSport } from '@/components/sport/SportProvider';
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

/** A match being played right now: the biggest thing on the screen. */
export function LiveMatchCard({
  match,
  matches,
  onSelect,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
}) {
  const note = scoreNote(match, matches, useSport());
  return (
    <Tappable
      match={match}
      label={`Update score: ${describe(match, matches)}`}
      onSelect={onSelect}
      className="court flex w-full flex-col rounded-xl p-4 sm:p-5"
    >
      <CourtLines variant="centre" />
      <span className="mb-3 flex items-center justify-between gap-3">
        <span className="font-semibold text-white/85">{matchLabel(match, matches)}</span>
        <LiveBadge />
      </span>
      <LiveSide match={match} side="A" matches={matches} />
      <span aria-hidden className="my-2.5 block h-px bg-white/25" />
      <LiveSide match={match} side="B" matches={matches} />
      {note && <span className="mt-3 block font-semibold text-white/90 tabular-nums">{note}</span>}
      {onSelect && (
        <span className="mt-4 flex h-12 items-center justify-center rounded-lg bg-ball text-lg font-semibold text-ink">
          Update score
        </span>
      )}
    </Tappable>
  );
}

function LiveSide({ match, side, matches }: { match: Match; side: Side; matches: Match[] }) {
  const score = sideScore(match, side);
  const name = sideName(match, side, matches);
  return (
    <span className="flex items-center gap-3">
      <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={name} />
      <span className="heading line-clamp-2 min-w-0 flex-1 text-lg wrap-anywhere sm:text-xl">{name}</span>
      <span className="text-right">
        <span
          key={score.main}
          className={cn(
            'figure block animate-bid-pop text-5xl sm:text-6xl',
            sideOnTop(match) === side ? 'text-ball' : 'text-white',
          )}
        >
          {score.main}
        </span>
        {score.note && <span className="mt-1 block text-[0.9375rem] text-white/85 tabular-nums">{score.note}</span>}
      </span>
    </span>
  );
}

/** Fixture or result, with the teams stacked so long names always fit. */
export function MatchCard({
  match,
  matches,
  onSelect,
  showLabel = true,
  className,
}: {
  match: Match;
  matches: Match[];
  onSelect?: SelectMatch;
  /** Off where the round is already named above the card. */
  showLabel?: boolean;
  className?: string;
}) {
  const decided = !!match.teamAId && !!match.teamBId;
  const done = match.status === 'done';
  const selectable = decided ? onSelect : undefined;
  const action = done ? 'Open result' : match.isLive ? 'Update score' : 'Score this match';
  const header = showLabel || match.isLive;
  const note = scoreNote(match, matches, useSport());
  return (
    <Tappable
      match={match}
      label={`${action}: ${describe(match, matches)}`}
      onSelect={selectable}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5',
        selectable && 'transition-colors hover:border-court',
        className,
      )}
    >
      <span className="min-w-0 flex-1">
        {header && (
          <span className="mb-1.5 flex min-h-6 items-center justify-between gap-2 text-[0.9375rem] font-semibold text-muted-foreground">
            {showLabel ? matchLabel(match, matches) : <span />}
            {match.isLive && <LiveBadge />}
          </span>
        )}
        <CardSide match={match} side="A" matches={matches} />
        <CardSide match={match} side="B" matches={matches} />
        {note && <span className="mt-1 block text-[0.9375rem] text-muted-foreground tabular-nums">{note}</span>}
      </span>
      {selectable && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
    </Tappable>
  );
}

function CardSide({ match, side, matches }: { match: Match; side: Side; matches: Match[] }) {
  const id = side === 'A' ? match.teamAId : match.teamBId;
  const score = sideScore(match, side);
  const done = match.status === 'done';
  const lost = done && !!match.winnerTeamId && match.winnerTeamId !== id;
  return (
    <span className="flex h-10 items-center gap-2.5">
      {id ? (
        <TeamBib id={id} name={sideName(match, side, matches)} size="sm" />
      ) : (
        <span aria-hidden className="size-8 shrink-0 rounded-sm border-2 border-dashed border-border" />
      )}
      <span
        className={cn(
          'min-w-0 flex-1 truncate font-semibold',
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
          <span className={cn('figure text-2xl', lost && 'text-muted-foreground', match.isLive && 'text-live')}>
            {score.main}
          </span>
        </>
      )}
    </span>
  );
}
