'use client';

import { MatchCard, type SelectMatch } from '@/components/matches/MatchCard';
import { TeamBib } from '@/components/teams/TeamBib';
import { groupByRound, isPlayable, type Match, type MatchRound } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/**
 * The knockout, round by round. A connected tree from `md` up. On phones the
 * rounds stack, starting with the one that matters most: the round being played,
 * or the final once it's over.
 */
export function BracketTree({
  matches,
  onSelect,
  onSheet = false,
  stage = false,
}: {
  matches: Match[];
  onSelect?: SelectMatch;
  /** On a projector, show only the last two rounds, which is what fits under a champion. */
  stage?: boolean;
  /** Full tree regardless of screen size, for the exported image. */
  onSheet?: boolean;
}) {
  const rounds = groupByRound(matches.filter((m) => m.stage === 'knockout'));
  if (rounds.length === 0) return null;
  const now = rounds.findIndex((r) => r.matches.some((m) => isPlayable(m) && m.status !== 'done'));
  const stacked = now === -1 ? [...rounds].reverse() : [...rounds.slice(now), ...rounds.slice(0, now).reverse()];
  return (
    <>
      {!onSheet && (
        <div className="flex flex-col gap-6 md:hidden">
          {stacked.map((r) => (
            <section key={r.key} aria-label={r.title}>
              <RoundTitle round={r} />
              <div className="flex flex-col gap-2.5">
                {r.matches.map((m) =>
                  m.isBye ? (
                    <Bye key={m._id} match={m} />
                  ) : (
                    <MatchCard key={m._id} match={m} matches={matches} onSelect={onSelect} showLabel={false} />
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      <Tree rounds={rounds} matches={matches} onSelect={onSelect} onSheet={onSheet} stage={stage} />
    </>
  );
}

function RoundTitle({ round: r }: { round: MatchRound }) {
  const playable = r.matches.filter(isPlayable);
  const done = playable.filter((m) => m.status === 'done').length;
  return (
    <h3 className="heading mb-3 flex items-baseline gap-2 text-lg">
      {r.title}
      <span className="font-sans text-[0.9375rem] font-normal tracking-normal text-muted-foreground">
        {done === playable.length ? 'Finished' : `${done} of ${playable.length} played`}
      </span>
    </h3>
  );
}

function Tree({
  rounds,
  matches,
  onSelect,
  onSheet,
  stage,
}: {
  rounds: MatchRound[];
  matches: Match[];
  onSelect?: SelectMatch;
  onSheet: boolean;
  stage: boolean;
}) {
  const firstOnStage = stage ? rounds.length - 2 : 0;
  return (
    <div className={cn('pb-2', onSheet ? 'flex' : 'hidden overflow-x-auto md:flex')}>
      {rounds.map((r, ri) => {
        const last = ri === rounds.length - 1;
        return (
          <section
            key={r.key}
            aria-label={r.title}
            className={cn(
              'flex flex-1 flex-col',
              onSheet ? 'min-w-0' : 'min-w-68',
              !last && 'pr-8',
              ri < firstOnStage && 'tv:hidden',
            )}
          >
            <RoundTitle round={r} />
            <div className="flex flex-1 flex-col">
              {r.matches.map((m) => (
                <div key={m._id} className={'relative flex flex-1 items-center py-1.5'}>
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
                        ri === firstOnStage && 'tv:hidden',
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
