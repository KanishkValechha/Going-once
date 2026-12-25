'use client';

import Link from 'next/link';
import { ListOrdered } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { AuctionResultsButton } from '@/components/matches/AuctionResultsButton';
import { BracketTree } from '@/components/matches/BracketTree';
import { ChampionBanner } from '@/components/matches/ChampionBanner';
import { SaveImageButton } from '@/components/matches/ExportSheet';
import { useScorePad } from '@/components/matches/ScorePad';
import { Place, Standings } from '@/components/matches/StandingsTable';
import { ShareButton } from '@/components/share/ShareButton';
import { Band, PageBody, TitleBand } from '@/components/shell/Band';
import { TabFrame } from '@/components/shell/Frames';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { findChampion, matchTally, type BracketView } from '@/helpers/matches';
import { shareTournament } from '@/helpers/share';

export default function TablePage() {
  const { id, progress } = useTournament();
  const data = useTournamentQuery(api.bracket.view);

  if (data === undefined) return <TabFrame title="Table" label="Loading the table" />;
  const champion = data ? findChampion(data) : null;
  return (
    <>
      {champion ? (
        <Band art="none" className="flex flex-col gap-6">
          <h1 className="display text-4xl sm:text-6xl">Table</h1>
          <ChampionBanner {...champion} />
        </Band>
      ) : (
        <TitleBand
          title="Table"
          detail={data ? tableDetail(data) : 'No matches drawn yet.'}
          aside={data && <Leaders data={data} />}
        />
      )}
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
                <Link href={`/admin/${id}/matches`} prefetch>
                  Draw matches
                </Link>
              </Button>
            }
          />
        )}
        {(data || progress.soldCount > 0) && <Downloads data={data} />}
      </PageBody>
    </>
  );
}

function tableDetail(data: BracketView): string {
  const { done, total } = matchTally(data.matches);
  return done === 0
    ? 'Fills in after the first result.'
    : done === total
      ? 'Final standings.'
      : `After ${done} of ${total} matches.`;
}

/** Who is top right now, one line per group. */
function Leaders({ data }: { data: BracketView }) {
  const groups = data.standings.filter((g) => g.rows.some((r) => r.played > 0));
  if (groups.length === 0 || groups.length > 2) return null;
  return (
    <ul aria-label="Top of the table" className="flex flex-col gap-3 sm:flex-row sm:gap-12">
      {groups.map(({ groupIndex, label, rows: [top] }) => (
        <li key={groupIndex} className="flex items-center gap-3">
          <Place n={1} first />
          <span className="min-w-0">
            <span className="heading block text-xl leading-tight wrap-anywhere sm:text-2xl">{top.name}</span>
            <span className="block text-white/90">
              {data.standings.length > 1 && `${label}, `}
              {top.points} {top.points === 1 ? 'point' : 'points'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Results({ data }: { data: BracketView }) {
  const { openMatch, pad } = useScorePad(data);
  const hasBracket = data.matches.some((m) => m.stage === 'knockout');
  // Once the final is played, the bracket is what people come back for.
  const over = hasBracket && findChampion(data) !== null;
  return (
    <>
      {!over && <Standings data={data} />}
      {hasBracket && (
        <section aria-label="Knockout">
          {data.standings.length > 0 && <h2 className="heading mb-4 text-2xl">Knockout</h2>}
          <BracketTree matches={data.matches} onSelect={openMatch} />
        </section>
      )}
      {over && <Standings data={data} />}
      {pad}
    </>
  );
}

function Downloads({ data }: { data: BracketView | null }) {
  const { id, tournament, progress } = useTournament();
  const champion = data ? findChampion(data) : null;
  // The message carries the live link, so there is nothing to send while that is closed.
  const open = tournament.status !== 'draft';
  return (
    <section aria-label="Save and share" className="flex flex-wrap gap-2 border-t border-border pt-6">
      {data && open && (
        <ShareButton
          share={shareTournament({
            name: tournament.name,
            token: tournament.viewerToken,
            data,
            view: 'table',
            closed: tournament.status === 'completed',
          })}
        />
      )}
      {data && (
        <SaveImageButton
          title={tournament.name}
          filename={`${tournament.name} table`}
          detail={champion ? undefined : tableDetail(data)}
          top={champion && <ChampionBanner {...champion} />}
          narrow={data.standings.length < 2 && !data.matches.some((m) => m.stage === 'knockout') ? 'table' : undefined}
        >
          <Standings data={data} onSheet />
          <BracketTree matches={data.matches} onSheet />
        </SaveImageButton>
      )}
      {progress.soldCount > 0 && <AuctionResultsButton tournamentId={id} />}
    </section>
  );
}
