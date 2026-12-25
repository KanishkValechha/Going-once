'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-nextjs/components';
import { api } from '@/convex/_generated/api';
import { DashboardFrame, TournamentFrame } from '@/components/shell/Frames';
import { GateScreen, SignedIn } from '@/components/shell/Gate';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { Button } from '@/components/ui/button';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SignedIn loading={<AdminLoading />}>
      <InvitedOnly>{children}</InvitedOnly>
    </SignedIn>
  );
}

/** Looks like the page that is about to open. */
function AdminLoading() {
  const id = usePathname().split('/')[2];
  if (id) return <TournamentFrame id={id} />;
  return (
    <DashboardFrame>
      <LoadingNote label="Loading tournaments" />
    </DashboardFrame>
  );
}

function InvitedOnly({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.currentUser);
  const { signOut, user } = useAuth();

  if (me === undefined) return <AdminLoading />;
  if (me === null) {
    return (
      <GateScreen
        title="You’re not on the list yet"
        body={
          user?.email
            ? `Ask an organizer to add ${user.email}, then come back here.`
            : 'Ask an organizer to add your email, then come back here.'
        }
        action={
          <Button variant="on-court" size="lg" onClick={() => void signOut()}>
            Sign out
          </Button>
        }
      />
    );
  }
  return children;
}
