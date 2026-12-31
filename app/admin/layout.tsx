'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { DashboardFrame, NewTournamentFrame, TournamentFrame } from '@/components/shell/Frames';
import { SignedIn } from '@/components/shell/Gate';
import { InvitedOnly } from '@/components/shell/InvitedOnly';
import { LoadingNote } from '@/components/shell/LoadingNote';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SignedIn loading={<AdminLoading />}>
      <InvitedOnly loading={<AdminLoading />}>{children}</InvitedOnly>
    </SignedIn>
  );
}

/** Looks like the page that is about to open. */
function AdminLoading() {
  const id = usePathname().split('/')[2];
  if (id === 'new') return <NewTournamentFrame />;
  if (id) return <TournamentFrame id={id} />;
  return (
    <DashboardFrame>
      <LoadingNote label="Loading tournaments" />
    </DashboardFrame>
  );
}
