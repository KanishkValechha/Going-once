'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';
import { ListOrdered } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { AuctionResultsButton } from '@/components/matches/AuctionResultsButton';
import { BracketTree } from '@/components/matches/BracketTree';
import { ChampionBanner } from '@/components/matches/ChampionBanner';
import { SaveImageButton } from '@/components/matches/ExportSheet';
import { useScorePad } from '@/components/matches/ScorePad';
import { Standings } from '@/components/matches/StandingsTable';
import { Band, PageBody } from '@/components/shell/Band';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { findChampion, type BracketView } from '@/helpers/matches';

export default function TablePage() {
  const { id, progress } = useTournament();
  const data = useQuery(api.bracket.view, { tournamentId: id });

  if (data === undefined) return <Spinner label="Loading the table" />;
  const champion = data ? findChampion(data) : null;
  return (
    <>
      <Band>
        <h1 className="display text-4xl sm:text-6xl">Table</h1>
        {champion && (
          <div className="mt-6">
            <ChampionBanner {...champion} />
          </div>
        )}
      </Band>
      <PageBody className="flex flex-col gap-8">
        {data ? (
          <Results data={data} />
        ) : (
          <EmptyState
            icon={ListOrdered}
            title="No table yet"
            body="Draw the matches and the table fills in as results arrive."
            action={
              <Button asChild>
                <Link href={`/admin/${id}/matches`}>Draw matches</Link>
              </Button>
            }
          />
        )}
        {(data || progress.soldCount > 0) && <Downloads data={data} />}
      </PageBody>
    </>
  );
}

function Results({ data }: { data: BracketView }) {
  const { openMatch, pad } = useScorePad(data);
  const hasBracket = data.matches.some((m) => m.stage === 'knockout');
  return (
    <>
      {hasBracket && data.standings.length === 0 && <BracketTree matches={data.matches} onSelect={openMatch} />}
      <Standings data={data} />
      {hasBracket && data.standings.length > 0 && (
        <section aria-label="Knockout">
          <h2 className="heading mb-4 text-2xl">Knockout</h2>
          <BracketTree matches={data.matches} onSelect={openMatch} />
        </section>
      )}
      {pad}
    </>
  );
}

function Downloads({ data }: { data: BracketView | null }) {
  const { id, tournament, progress } = useTournament();
  const champion = data ? findChampion(data) : null;
  return (
    <section aria-label="Save and share" className="flex flex-wrap gap-2 border-t border-border pt-6">
      {data && (
        <SaveImageButton
          title={tournament.name}
          filename={`${tournament.name} table`}
          top={champion && <ChampionBanner {...champion} />}
        >
          <Standings data={data} onSheet />
          <BracketTree matches={data.matches} onSheet />
        </SaveImageButton>
      )}
      {progress.soldCount > 0 && <AuctionResultsButton tournamentId={id} />}
    </section>
  );
}
