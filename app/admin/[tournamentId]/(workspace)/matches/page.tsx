'use client';

import { useMutation, useQuery } from 'convex/react';
import { Shuffle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { BracketTree } from '@/components/matches/BracketTree';
import { DrawMatches } from '@/components/matches/DrawMatches';
import { SaveImageButton } from '@/components/matches/ExportSheet';
import { FixtureSheet } from '@/components/matches/FixtureSheet';
import { MatchBand } from '@/components/matches/LiveScore';
import { MatchList } from '@/components/matches/MatchList';
import { useScorePad } from '@/components/matches/ScorePad';
import { Band, PageBody } from '@/components/shell/Band';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Spinner } from '@/components/ui/spinner';
import { attempt } from '@/helpers/errors';
import { matchTally, type BracketView } from '@/helpers/matches';
import { FORMAT_LABEL } from '@/helpers/tournament';

export default function MatchesPage() {
  const { id } = useTournament();
  const data = useQuery(api.bracket.view, { tournamentId: id });

  if (data === undefined) return <Spinner label="Loading matches" />;
  return data ? <MatchDay data={data} /> : <NotDrawn />;
}

function NotDrawn() {
  return (
    <>
      <Band>
        <h1 className="display text-4xl sm:text-6xl">Matches</h1>
      </Band>
      <PageBody>
        <DrawMatches />
      </PageBody>
    </>
  );
}

function Progress({ data }: { data: BracketView }) {
  const { done, total, complete } = matchTally(data.matches);
  if (complete) return <>All {total} matches played.</>;
  if (done === 0) return <>Tap a match when it kicks off to keep the score.</>;
  return (
    <>
      {done} of {total} matches played.
    </>
  );
}

function MatchDay({ data }: { data: BracketView }) {
  const { openMatch, pad } = useScorePad(data);
  const hasBracket = data.matches.some((m) => m.stage === 'knockout');
  return (
    <>
      <MatchBand
        title="Matches"
        detail={
          <>
            {FORMAT_LABEL[data.bracket.format]}. <Progress data={data} />
          </>
        }
        matches={data.matches}
        onSelect={openMatch}
      />
      <PageBody className="flex flex-col gap-10">
        <MatchList matches={data.matches} onSelect={openMatch} />
        {hasBracket && (
          <section aria-label="Knockout bracket">
            <h2 className="heading mb-4 text-2xl">Knockout bracket</h2>
            <BracketTree matches={data.matches} onSelect={openMatch} />
          </section>
        )}
        <ManageMatches data={data} />
      </PageBody>
      {pad}
    </>
  );
}

/** The rarely-needed actions, kept at the bottom away from scoring. */
function ManageMatches({ data }: { data: BracketView }) {
  const { id, tournament } = useTournament();
  const generate = useMutation(api.bracket.generate);
  const reset = useMutation(api.bracket.reset);
  const confirm = useConfirm();

  const { done, total } = matchTally(data.matches);
  const { format, groupCount, advancePerGroup } = data.bracket;
  // One column on a narrow image reads better on a phone, until the list gets long.
  const narrow = total <= 10 && !data.matches.some((m) => m.stage === 'knockout');
  const started = data.matches.some((m) => !m.isBye && (m.isLive || m.status === 'done'));
  const loss = started ? 'Every score so far will be lost. This can’t be undone.' : 'No scores have been entered yet.';

  async function drawAgain() {
    if (!(await confirm({ title: 'Draw the matches again?', body: loss, action: 'Draw again', destructive: started })))
      return;
    const ok = await attempt(
      () =>
        generate({
          tournamentId: id,
          format,
          ...(format === 'groups_knockout'
            ? { groupCount: groupCount ?? 2, advancePerGroup: advancePerGroup ?? 2 }
            : {}),
        }),
      'Could not draw the matches again',
    );
    if (ok) toast.success('New matches drawn');
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete all matches?',
      body: `${loss} You can then pick a different format.`,
      action: 'Delete matches',
      destructive: true,
    });
    if (ok && (await attempt(() => reset({ tournamentId: id }), 'Could not delete the matches'))) {
      toast.success('Matches deleted');
    }
  }

  return (
    <section aria-label="Manage matches" className="flex flex-wrap gap-2 border-t border-border pt-6">
      <SaveImageButton
        title={tournament.name}
        detail={`${done} of ${total} matches played.`}
        filename={`${tournament.name} matches`}
        narrow={narrow ? 'list' : undefined}
      >
        <FixtureSheet data={data} narrow={narrow} />
      </SaveImageButton>
      <Button variant="ghost" onClick={() => void drawAgain()}>
        <Shuffle /> Draw again
      </Button>
      <Button variant="destructive-quiet" onClick={() => void remove()}>
        <Trash2 /> Delete matches
      </Button>
    </section>
  );
}
