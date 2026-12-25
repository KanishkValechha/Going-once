'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { MatchCard, type SelectMatch } from '@/components/matches/MatchCard';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { groupByRound, isPlayable, matchLabel, sideName, upNext, type Match, type MatchRound } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * Matches in the order people need them: up next, then every round. Anything
 * being played sits above, in the page's <MatchBand>.
 * Only the round being played starts open, so finished results stay out of the
 * way but one tap from view.
 */
export function MatchList({
  matches,
  onSelect,
  stripAbove = false,
}: {
  matches: Match[];
  onSelect?: SelectMatch;
  /** The page has an <UpNextStrip> for projectors, so leave the cards out there. */
  stripAbove?: boolean;
}) {
  const playable = matches.filter(isPlayable);
  const rounds = groupByRound(playable);
  const { next, more, round } = upNext(matches);
  const grouped = next.some((m) => (m.groupIndex ?? 0) > 0);
  const current = rounds.find((r) => r.matches.some((m) => m.status !== 'done')) ?? rounds[rounds.length - 1];

  return (
    <div className="@container flex flex-col gap-8">
      {next.length > 0 && (
        <section aria-label="Up next" className={cn(stripAbove && 'tv:hidden')}>
          <h2 className="heading mb-3 flex items-baseline gap-2.5 text-2xl">
            Up next
            {round && (
              <span className="font-sans text-base font-normal tracking-normal text-muted-foreground">{round}</span>
            )}
          </h2>
          <div className={cn('grid grid-cols-1 gap-3 @xl:grid-cols-2', next.length === 3 && '@3xl:grid-cols-3')}>
            {next.map((m) => (
              // The heading already names the round, unless there are two of them or a group to tell apart.
              <MatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} showLabel={!round || grouped} />
            ))}
          </div>
          {more > 0 && <p className="mt-3 text-muted-foreground">And {more} more in this round.</p>}
        </section>
      )}

      <section aria-label="All matches">
        <h2 className="heading mb-3 text-2xl">All matches</h2>
        <div className="flex flex-col gap-2">
          {rounds.map((r) => (
            <RoundSection
              // Remounts when the round becomes current, so it opens by itself.
              key={`${r.key}-${r.key === current?.key}`}
              round={r}
              matches={matches}
              defaultOpen={r.key === current?.key}
              onSelect={onSelect}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

/** The next matches on a single line, for a projector whose table takes up the rest of the screen. */
export function UpNextStrip({ matches }: { matches: Match[] }) {
  const { next, more, round } = upNext(matches, 3);
  const grouped = next.some((m) => (m.groupIndex ?? 0) > 0);
  if (next.length === 0) return null;
  return (
    <section aria-label="Up next" className="hidden items-center gap-8 tv:flex">
      <h2 className="heading shrink-0 text-xl">
        Up next
        {round && (
          <span className="ml-2 font-sans text-base font-normal tracking-normal text-muted-foreground">{round}</span>
        )}
      </h2>
      <ul className="flex min-w-0 flex-1 justify-between gap-8">
        {next.map((m) => (
          <li key={m._id} className="flex min-w-0 items-center gap-2 text-lg font-semibold">
            {(!round || grouped) && (
              <span className="shrink-0 font-normal text-muted-foreground">
                {/* The heading has the round, so only the group is left to say. */}
                {round ? matchLabel(m, matches).split(',')[0] : matchLabel(m, matches)}
              </span>
            )}
            <TeamBib id={m.teamAId} name={sideName(m, 'A', matches)} size="xs" />
            <span className="truncate">{sideName(m, 'A', matches)}</span>
            <span className="font-normal text-muted-foreground">v</span>
            <TeamBib id={m.teamBId} name={sideName(m, 'B', matches)} size="xs" />
            <span className="truncate">{sideName(m, 'B', matches)}</span>
          </li>
        ))}
        {more > 0 && <li className="shrink-0 text-lg text-muted-foreground">and {more} more</li>}
      </ul>
    </section>
  );
}

function RoundSection({
  round,
  matches,
  defaultOpen,
  onSelect,
}: {
  round: MatchRound;
  matches: Match[];
  defaultOpen: boolean;
  onSelect?: SelectMatch;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const done = round.matches.filter((m) => m.status === 'done').length;
  const grouped = round.matches.some((m) => (m.groupIndex ?? 0) > 0);
  return (
    <div>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex h-12 w-full items-center gap-2 rounded-lg bg-surface-2 px-3 text-left font-semibold"
        >
          <span className="flex-1">{round.title}</span>
          {round.matches.some((m) => m.isLive) && <LiveBadge />}
          <span className="text-muted-foreground tabular-nums">
            {done === round.matches.length ? 'Finished' : `${done} of ${round.matches.length} played`}
          </span>
          <ChevronDown
            aria-hidden
            className={cn('size-5 text-muted-foreground transition-transform', open && 'rotate-180')}
          />
        </button>
      </h3>
      {open && (
        <div
          className={cn(
            'grid grid-cols-1 gap-2 py-2',
            // Cricket scores need the overs beside them, so their cards wait for more room.
            round.matches.some((m) => m.cricket) ? '@3xl:grid-cols-2' : '@xl:grid-cols-2',
          )}
        >
          {round.matches.map((m) => (
            <MatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} showLabel={grouped} />
          ))}
        </div>
      )}
    </div>
  );
}
