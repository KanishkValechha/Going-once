'use client';

import Link from 'next/link';
import { useWayIn, type WayInState } from '@/components/landing/useWayIn';

/** The way into the app. With the note about invitations when `noteClassName` is given. */
export function WayIn({
  visitor,
  className,
  noteClassName,
}: {
  visitor: WayInState;
  className: string;
  noteClassName?: string;
}) {
  const who = useWayIn(visitor);
  if (who === 'member') {
    return (
      <Link href="/admin" className={className}>
        Your tournaments
      </Link>
    );
  }
  if (who === 'waiting') {
    return (
      <p className={noteClassName}>
        You’re signed in, but not on the list yet. Ask an organizer to add your email, then reload this page.
      </p>
    );
  }
  return (
    <>
      <a href="/sign-in" className={className}>
        Sign in
      </a>
      {noteClassName && (
        <p className={noteClassName}>
          <span>Running a tournament is by invitation.</span> <span data-short>Invitation only.</span>{' '}
          <a href="/sign-up">
            <span data-long>Got yours?&nbsp;</span>Create your account
          </a>
        </p>
      )}
    </>
  );
}

/** One small link for the top bar. Nothing for someone still waiting to be added. */
export function HeaderWayIn({ visitor, className }: { visitor: WayInState; className: string }) {
  const who = useWayIn(visitor);
  if (who === 'waiting') return null;
  return who === 'member' ? (
    <Link href="/admin" className={className}>
      Your tournaments
    </Link>
  ) : (
    <a href="/sign-in" className={className}>
      Sign in
    </a>
  );
}
