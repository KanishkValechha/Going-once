'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { api } from '@/convex/_generated/api';
import { SignupsView } from '@/components/registration/SignupsView';
import { CaptainsView } from '@/components/squads/CaptainsView';
import { PlayersView } from '@/components/squads/PlayersView';
import { TeamsView } from '@/components/squads/TeamsView';
import { PageBody, TitleBand } from '@/components/shell/Band';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { Segmented } from '@/components/ui/segmented';
import { formatAmount } from '@/helpers/format';

const VIEWS = ['teams', 'players', 'signups', 'captains'] as const;
type View = (typeof VIEWS)[number];

export default function SquadsPage() {
  const { tournament, teams, progress } = useTournament();
  const players = useTournamentQuery(api.players.listByTournament);
  const form = useTournamentQuery(api.registrationForms.get);
  const pathname = usePathname();
  const requested = useSearchParams().get('view');
  const view: View = VIEWS.find((v) => v === requested) ?? 'teams';

  return (
    <>
      <TitleBand
        title="Squads"
        detail={
          progress.soldCount > 0
            ? `${progress.soldCount} of ${progress.playerCount} players sold for ${formatAmount(progress.spent)}.`
            : `Up to ${tournament.rosterSize} players in each squad.`
        }
      />
      <PageBody className="flex flex-col gap-6">
        <Segmented
          label="Squads view"
          value={view}
          // The address changes without asking the server, which has nothing to add. useSearchParams follows it.
          onChange={(v) => window.history.replaceState(null, '', v === 'teams' ? pathname : `${pathname}?view=${v}`)}
          options={[
            { value: 'teams', label: 'Teams', count: teams.length },
            { value: 'players', label: 'Players', count: players?.length ?? progress.playerCount },
            { value: 'signups', label: 'Sign-ups', count: form?.pendingCount },
            { value: 'captains', label: 'Captains', count: players?.filter((p) => p.isCaptain).length },
          ]}
        />
        {view === 'signups' ? (
          <SignupsView form={form} />
        ) : players === undefined ? (
          <LoadingNote label="Loading squads" />
        ) : view === 'teams' ? (
          <TeamsView players={players} />
        ) : view === 'players' ? (
          <PlayersView players={players} />
        ) : (
          <CaptainsView players={players} />
        )}
      </PageBody>
    </>
  );
}
