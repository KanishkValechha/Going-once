'use client';

import type { ReactNode } from 'react';
import { LiveLinkButton } from '@/components/shell/LiveLink';
import { useTournament } from '@/components/shell/TournamentContext';
import { WorkspaceShell } from '@/components/shell/TournamentNav';

/** Each page inside starts with a <Band>, which carries on from the blue header. */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { id, tournament, progress } = useTournament();
  return (
    <WorkspaceShell
      id={id}
      name={tournament.name}
      live={progress.liveMatchCount > 0}
      action={<LiveLinkButton onCourt />}
    >
      {children}
    </WorkspaceShell>
  );
}
