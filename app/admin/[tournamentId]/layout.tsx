'use client';

import { use, type ReactNode } from 'react';
import { TournamentProvider } from '@/components/shell/TournamentContext';
import type { Id } from '@/types';

export default function TournamentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ tournamentId: string }>;
}) {
  const { tournamentId } = use(params);
  return <TournamentProvider id={tournamentId as Id<'tournaments'>}>{children}</TournamentProvider>;
}
