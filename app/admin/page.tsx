'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import { Plus } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { DashboardFrame } from '@/components/shell/Frames';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { TournamentCard, TournamentRow } from '@/components/tournaments/TournamentCard';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MAX_ON_AIR } from '@/convex/lib/limits';
import { isFinished } from '@/helpers/tournament';

export default function Dashboard() {
  const tournaments = useQuery(api.tournaments.dashboard);
  const places = useQuery(api.tournaments.onAir);
  // The query returns newest first. A match being played moves its tournament to the top.
  const open = tournaments?.filter((t) => !isFinished(t)) ?? [];
  const onAir = open
    .filter((t) => t.status === 'live')
    .sort((a, b) => Number(b.liveMatchCount > 0) - Number(a.liveMatchCount > 0));
  const offAir = open.filter((t) => t.status !== 'live');
  const finished = tournaments?.filter((t) => isFinished(t)) ?? [];

  return (
    // An empty dashboard has its button in the middle of the page instead.
    <DashboardFrame action={tournaments && (tournaments.length > 0 ? <NewTournamentLink /> : null)}>
      {tournaments === undefined ? (
        <LoadingNote label="Loading tournaments" />
      ) : tournaments.length === 0 ? (
        <EmptyState
          title="No tournaments yet"
          body="Name it and pick a sport. You’ll add teams and players next."
          action={<NewTournamentLink />}
          className="py-16"
        />
      ) : (
        <div className="flex flex-col gap-10">
          <Group
            title="On air"
            detail={places && `${places.mine.length + places.othersCount} of ${MAX_ON_AIR} places used`}
            tournaments={onAir}
            onAir
          />
          <Group title="Off air" tournaments={offAir} />
          <Group title="Finished" tournaments={finished} />
        </div>
      )}
    </DashboardFrame>
  );
}

function NewTournamentLink() {
  return (
    <Button variant="ball" size="lg" asChild>
      <Link href="/admin/new" prefetch>
        <Plus /> New tournament
      </Link>
    </Button>
  );
}

function Group({
  title,
  detail,
  tournaments,
  onAir = false,
}: {
  title: string;
  detail?: string;
  tournaments: ComponentProps<typeof TournamentCard>['tournament'][];
  /** Cards for what is on air, plain rows for the rest. */
  onAir?: boolean;
}) {
  if (tournaments.length === 0) return null;
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-4 sm:mb-4">
        <h2 className="heading text-2xl">{title}</h2>
        {detail && <p className="text-muted-foreground">{detail}</p>}
      </div>
      {onAir ? (
        <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {tournaments.map((t) => (
            <TournamentCard key={t._id} tournament={t} />
          ))}
        </div>
      ) : (
        <div className="ruled md:grid md:grid-cols-2 md:gap-x-10 md:border-b-0 md:[&>:nth-child(2)]:border-t-0">
          {tournaments.map((t) => (
            <TournamentRow key={t._id} tournament={t} />
          ))}
        </div>
      )}
    </section>
  );
}
