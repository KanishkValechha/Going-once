'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { AppHeader, PageMain } from '@/components/shell/AppHeader';
import { FullScreenSpinner, GateScreen, SignedIn } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';

export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <SignedIn>
      <AdminsOnly>{children}</AdminsOnly>
    </SignedIn>
  );
}

function AdminsOnly({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.currentUser);
  if (me === undefined) return <FullScreenSpinner />;
  if (me?.role !== 'admin') {
    return (
      <GateScreen
        title="This page is for admins"
        body="Only admins can see and change who has access."
        action={
          <Button variant="ball" size="lg" asChild>
            <Link href="/admin">Your tournaments</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
      <AppHeader />
      <PageMain>{children}</PageMain>
    </>
  );
}
