'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { AppHeader } from '@/components/shell/AppHeader';
import { Band, PageBody } from '@/components/shell/Band';
import { PeopleBand } from '@/components/shell/Frames';
import { GateScreen, SignedIn } from '@/components/shell/Gate';
import { InvitedOnly } from '@/components/shell/InvitedOnly';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { Button } from '@/components/ui/button';

export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <SignedIn loading={<InternalLoading />}>
      <InvitedOnly loading={<InternalLoading />}>
        <AdminsOnly>{children}</AdminsOnly>
      </InvitedOnly>
    </SignedIn>
  );
}

/** The header and the band of the page that is about to open. */
function InternalLoading() {
  const onPeople = usePathname() === '/internal';
  return (
    <>
      <AppHeader />
      <main className="pb-16">
        {onPeople ? (
          <PeopleBand />
        ) : (
          <Band art="mark">
            <h1 className="display text-4xl sm:text-7xl">Hard court</h1>
          </Band>
        )}
        <PageBody>
          <LoadingNote label={onPeople ? 'Loading people' : 'Loading the design system'} />
        </PageBody>
      </main>
    </>
  );
}

function AdminsOnly({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.currentUser);
  if (me === undefined) return <InternalLoading />;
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
      <main className="pb-16">{children}</main>
    </>
  );
}
