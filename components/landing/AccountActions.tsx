'use client';

import Link from 'next/link';
import { Authenticated, Unauthenticated, useQuery } from 'convex/react';
import { ArrowRight } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Button } from '@/components/ui/button';

/** Sign in, with sign-up for people who were invited, or the way into the app for people already signed in. */
export function AccountActions() {
  return (
    <div className="flex min-h-13 flex-col gap-4">
      <Unauthenticated>
        <Button variant="ball" size="lg" asChild className="sm:min-w-48 sm:self-start">
          <a href="/sign-in">Sign in</a>
        </Button>
        <p className="max-w-md text-white/90">
          Running tournaments is by invitation, so ask an organizer to add your email.{' '}
          <a href="/sign-up" className="inline-block py-1.5 font-semibold text-white underline underline-offset-4">
            Been invited? Create your account
          </a>
        </p>
      </Unauthenticated>
      <Authenticated>
        <Member />
      </Authenticated>
    </div>
  );
}

function Member() {
  const me = useQuery(api.users.currentUser);
  if (me === undefined) return null;
  if (me === null) {
    return (
      <p className="max-w-md rounded-lg bg-white/14 p-4 text-lg">
        You’re signed in, but not on the list yet. Ask an organizer to add your email, then reload this page.
      </p>
    );
  }
  return (
    <Button variant="ball" size="lg" asChild className="sm:self-start">
      <Link href="/admin">
        Your tournaments <ArrowRight />
      </Link>
    </Button>
  );
}

/** Small header link that matches the visitor's state. */
export function HeaderAction() {
  return (
    <>
      <Unauthenticated>
        <Button variant="on-court" asChild>
          <a href="/sign-in">Sign in</a>
        </Button>
      </Unauthenticated>
      <Authenticated>
        <Button variant="on-court" asChild>
          <Link href="/admin">Open app</Link>
        </Button>
      </Authenticated>
    </>
  );
}
