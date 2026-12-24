'use client';

import { BracketTree } from '@/components/matches/BracketTree';
import { MatchCard } from '@/components/matches/MatchCard';
import { groupByRound, type BracketView } from '@/helpers/matches';

/** Every match on one page, for the saved image. */
export function FixtureSheet({ data }: { data: BracketView }) {
  const rounds = groupByRound(data.matches.filter((m) => m.stage === 'group'));
  const grouped = data.standings.length > 1;
  return (
    <>
      {rounds.map((r) => (
        <div key={r.key}>
          <p className="heading mb-3 text-xl">{r.title}</p>
          <div className="grid grid-cols-3 gap-3">
            {r.matches.map((m) => (
              <MatchCard key={m._id} match={m} matches={data.matches} showLabel={grouped} />
            ))}
          </div>
        </div>
      ))}
      <BracketTree matches={data.matches} onSheet />
    </>
  );
}
