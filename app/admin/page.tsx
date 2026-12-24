'use client';

import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { AppHeader, PageMain } from '@/components/shell/AppHeader';
import { CreateTournament } from '@/components/tournaments/CreateTournament';
import { TournamentCard } from '@/components/tournaments/TournamentCard';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { isFinished } from '@/helpers/tournament';

export default function Dashboard() {
  const tournaments = useQuery(api.tournaments.dashboard);
  // Unfinished first; the query already returns newest first within each.
  const active = tournaments?.filter((t) => !isFinished(t)) ?? [];
  const finished = tournaments?.filter((t) => isFinished(t)) ?? [];

  return (
    <>
      <AppHeader />
      <PageMain>
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="display text-3xl sm:text-4xl">Your tournaments</h1>
          {!!tournaments?.length && <CreateTournament />}
        </div>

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
                <p className="mb-3 text-lg font-semibold text-muted-foreground">Finished</p>
                <Grid tournaments={finished} />
              </section>
            )}
          </div>
        )}
      </PageMain>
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
