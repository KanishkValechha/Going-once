'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-nextjs/components';
import { LogOut, Trophy, Users } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';

/** Header for screens outside a tournament: the dashboard and the people list. */
export function AppHeader() {
  const me = useQuery(api.users.currentUser);
  const { signOut } = useAuth();
  const onPeople = usePathname().startsWith('/internal');

  return (
    <header className="border-b border-border bg-surface pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/admin" aria-label="Going Once, your tournaments" className="flex min-h-11 items-center rounded-lg">
          <Logo size="sm" />
        </Link>
        <div className="flex items-center gap-1">
          {onPeople && (
            <Button variant="ghost" asChild>
              <Link href="/admin">
                <Trophy /> Tournaments
              </Link>
            </Button>
          )}
          {me?.role === 'admin' && !onPeople && (
            <Button variant="ghost" asChild>
              <Link href="/internal">
                <Users /> People
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => void signOut()}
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

/** Page container used by every non-stage screen. */
export function PageMain({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">{children}</main>;
}
