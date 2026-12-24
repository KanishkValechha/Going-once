'use client';

import { MatchCard, type SelectMatch } from '@/components/matches/MatchCard';
import { TeamBib } from '@/components/teams/TeamBib';
import { groupByRound, isPlayable, type Match } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * The knockout, round by round. Phones swipe one round at a time with the next
 * one peeking in; from `md` up it becomes a connected tree.
 */
export function BracketTree({
  matches,
  onSelect,
  onSheet = false,
}: {
  matches: Match[];
  onSelect?: SelectMatch;
  /** Full tree regardless of screen size, for the exported image. */
  onSheet?: boolean;
}) {
  const rounds = groupByRound(matches.filter((m) => m.stage === 'knockout'));
  if (rounds.length === 0) return null;
  return (
    <div
      className={cn(
        'flex pb-2',
        !onSheet && '-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6',
      )}
    >
      {rounds.map((r, ri) => {
        const last = ri === rounds.length - 1;
        const playable = r.matches.filter(isPlayable);
        const done = playable.filter((m) => m.status === 'done').length;
        return (
          <section
            key={r.key}
            aria-label={r.title}
            className={cn(
              'flex shrink-0 snap-start flex-col',
              onSheet ? 'min-w-0 flex-1 shrink' : 'w-[80%] max-w-80 md:w-auto md:max-w-none md:min-w-68 md:flex-1',
              !last && (onSheet ? 'pr-8' : 'pr-3 md:pr-8'),
            )}
          >
            <h3 className="heading mb-3 flex items-baseline gap-2 text-lg">
              {r.title}
              <span className="font-sans text-[0.9375rem] font-normal tracking-normal text-muted-foreground">
                {done === playable.length ? 'Finished' : `${done} of ${playable.length} played`}
              </span>
            </h3>
            <div className="flex flex-1 flex-col">
              {r.matches.map((m) => (
                <div key={m._id} className={cn('relative flex items-center py-1.5', onSheet ? 'flex-1' : 'md:flex-1')}>
                  {m.isBye ? (
                    <Bye match={m} />
                  ) : (
                    <MatchCard match={m} matches={matches} onSelect={onSelect} showLabel={false} />
                  )}
                  {!last && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute -right-4 w-4 border-input/70',
                        !onSheet && 'hidden md:block',
                        m.slot % 2 === 0
                          ? 'top-1/2 bottom-0 rounded-tr-lg border-t-2 border-r-2'
                          : 'top-0 bottom-1/2 rounded-br-lg border-r-2 border-b-2',
                      )}
                    />
                  )}
                  {ri > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-1/2 -left-4 w-4 border-t-2 border-input/70',
                        !onSheet && 'hidden md:block',
                      )}
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Bye({ match }: { match: Match }) {
  const id = match.teamAId ?? match.teamBId;
  const name = match.teamAName ?? match.teamBName;
  return (
    <div className="flex w-full items-center gap-2.5 rounded-xl border border-dashed border-input/60 px-3 py-2 text-muted-foreground">
      <TeamBib id={id} name={name} size="sm" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-semibold">{name}</span>
        <span className="text-[0.9375rem]">Straight through</span>
      </span>
    </div>
  );
}
