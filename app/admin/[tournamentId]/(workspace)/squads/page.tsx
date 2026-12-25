'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { SignupsView } from '@/components/registration/SignupsView';
import { CaptainsView } from '@/components/squads/CaptainsView';
import { PlayersView } from '@/components/squads/PlayersView';
import { TeamsView } from '@/components/squads/TeamsView';
import { PageBody, TitleBand } from '@/components/shell/Band';
import { useTournament } from '@/components/shell/TournamentContext';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { formatAmount } from '@/helpers/format';

const VIEWS = ['teams', 'players', 'signups', 'captains'] as const;
type View = (typeof VIEWS)[number];

export default function SquadsPage() {
  const { id, tournament, teams, progress } = useTournament();
  const players = useQuery(api.players.listByTournament, { tournamentId: id });
  const form = useQuery(api.registrationForms.get, { tournamentId: id });
  const router = useRouter();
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
            : `${tournament.rosterSize} players in each squad.`
        }
      />
      <PageBody className="flex flex-col gap-6">
        <Segmented
          label="Squads view"
          value={view}
          onChange={(v) => router.replace(v === 'teams' ? pathname : `${pathname}?view=${v}`, { scroll: false })}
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
          <Spinner label="Loading squads" />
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
