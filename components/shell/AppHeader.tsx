'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-nextjs/components';
import { LogOut, Trophy, Users } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { isSessionOver } from '@/helpers/accessToken';

/** Header for screens outside a tournament: the dashboard and the people list. */
export function AppHeader() {
  const me = useQuery(api.users.currentUser);
  const { signOut } = useAuth();
  const onPeople = usePathname().startsWith('/internal');

  async function leave() {
    try {
      await signOut();
    } catch (error) {
      // Already signed out in another tab, so there is nothing left to end.
      if (error instanceof TypeError && (await isSessionOver())) window.location.assign('/');
      else throw error;
    }
  }

  return (
    <header className="page-header relative z-10 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/admin"
          prefetch
          aria-label="Going Once, your tournaments"
          className="flex min-h-11 items-center rounded-lg"
        >
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          {onPeople && (
            <Button variant="court-ghost" asChild>
              <Link href="/admin" prefetch>
                <Trophy /> Tournaments
              </Link>
            </Button>
          )}
          {me?.role === 'admin' && !onPeople && (
            <Button variant="court-ghost" asChild>
              <Link href="/internal" prefetch>
                <Users /> People
              </Link>
            </Button>
          )}
          <Button
            variant="court-ghost"
            onClick={() => void leave()}
            title={me ? `Signed in as ${me.email}` : undefined}
            className="max-sm:size-11 max-sm:px-0"
          >
            <LogOut /> <span className="max-sm:sr-only">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
