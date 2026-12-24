'use client';

import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { AppHeader } from '@/components/shell/AppHeader';
import { Band, PageBody } from '@/components/shell/Band';
import { CreateTournament } from '@/components/tournaments/CreateTournament';
import { TournamentCard } from '@/components/tournaments/TournamentCard';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { isFinished } from '@/helpers/tournament';

export default function Dashboard() {
  const tournaments = useQuery(api.tournaments.dashboard);
  // Unfinished first; the query already returns newest first within each.
  // Whatever is happening now comes first, then what is on air, then the rest.
  const heat = (t: { liveMatchCount: number; status: string }) =>
    t.liveMatchCount > 0 ? 2 : t.status === 'live' ? 1 : 0;
  const active = tournaments?.filter((t) => !isFinished(t)).sort((a, b) => heat(b) - heat(a)) ?? [];
  const finished = tournaments?.filter((t) => isFinished(t)) ?? [];

  return (
    <>
      <AppHeader />
      <Band art="mark" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="display text-4xl sm:text-6xl">Your tournaments</h1>
        {!!tournaments?.length && <CreateTournament />}
      </Band>
      <PageBody className="pb-16">
        {tournaments === undefined ? (
          <Spinner label="Loading tournaments" />
        ) : tournaments.length === 0 ? (
          <EmptyState
            title="No tournaments yet"
            body="Give it a name and a format. You’ll add teams and players next."
            action={<CreateTournament />}
            className="py-16"
          />
        ) : (
          <div className="flex flex-col gap-10">
            {active.length > 0 && <Grid tournaments={active} />}
            {finished.length > 0 && (
              <section>
                <h2 className="heading mb-4 text-2xl">Finished</h2>
                <Grid tournaments={finished} />
              </section>
            )}
          </div>
        )}
      </PageBody>
    </>
  );
}

function Grid({ tournaments }: { tournaments: React.ComponentProps<typeof TournamentCard>['tournament'][] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {tournaments.map((t) => (
        <TournamentCard key={t._id} tournament={t} />
      ))}
    </div>
  );
}
