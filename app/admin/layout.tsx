'use client';

import type { ReactNode } from 'react';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-nextjs/components';
import { api } from '@/convex/_generated/api';
import { FullScreenSpinner, GateScreen, SignedIn } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <SignedIn>
      <InvitedOnly>{children}</InvitedOnly>
    </SignedIn>
  );
}

function InvitedOnly({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.currentUser);
  const { signOut, user } = useAuth();

  if (me === undefined) return <FullScreenSpinner />;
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
