'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LiveMatchCard, MatchCard, describe, type SelectMatch } from '@/components/matches/MatchCard';
import { LiveBadge } from '@/components/ui/badge';
import { groupByRound, isPlayable, isUpcoming, type Match, type MatchRound } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * Matches in the order people need them: on now, up next, then every round.
 * Only the round being played starts open, so finished results stay out of the
 * way but one tap from view.
 */
export function MatchList({ matches, onSelect }: { matches: Match[]; onSelect?: SelectMatch }) {
  const playable = matches.filter(isPlayable);
  const live = playable.filter((m) => m.isLive);
  const rounds = groupByRound(playable);
  const upNext = rounds
    .flatMap((r) => r.matches)
    .filter(isUpcoming)
    .slice(0, 2);
  const current = rounds.find((r) => r.matches.some((m) => m.status !== 'done')) ?? rounds[rounds.length - 1];

  return (
    <div className="flex flex-col gap-8">
      {live.length > 0 && (
        <section aria-label="On now">
          <h2 className="heading mb-3 text-xl">On now</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
            {live.map((m) => (
              <LiveMatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} />
            ))}
          </div>
          <p className="sr-only" aria-live="polite" aria-atomic>
            {live.map((m) => describe(m, matches)).join('. ')}
          </p>
        </section>
      )}

      {upNext.length > 0 && (
        <section aria-label="Up next">
          <h2 className="heading mb-3 text-xl">Up next</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {upNext.map((m) => (
              <MatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} />
            ))}
          </div>
        </section>
      )}

      <section aria-label="All matches">
        <h2 className="heading mb-3 text-xl">All matches</h2>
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
        <div className="grid grid-cols-1 gap-2 py-2 sm:grid-cols-2">
          {round.matches.map((m) => (
            <MatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} showLabel={grouped} />
          ))}
        </div>
      )}
    </div>
  );
}
