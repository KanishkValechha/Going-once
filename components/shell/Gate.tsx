'use client';

import type { ReactNode } from 'react';
import { Authenticated, AuthLoading, Unauthenticated } from 'convex/react';
import { Logo, Watermark } from '@/components/brand/Logo';
import { useWarnAboutUnsavedEdits } from '@/components/registration/unsavedEdits';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/** Full-screen message for anyone who can't go further yet. */
export function GateScreen({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="court flex min-h-dvh flex-col p-6 sm:p-10">
      <Watermark className="max-sm:top-[38%] max-sm:-right-[45%] max-sm:h-[36rem]" />
      <Logo className="h-12 self-start" />
      <div className="mt-auto flex max-w-md flex-col items-start gap-4 sm:my-auto">
        <h1 className="display text-4xl sm:text-5xl">{title}</h1>
        <p className="text-lg text-white/85">{body}</p>
        {action}
      </div>
    </div>
  );
}

export function FullScreenSpinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner label={label} />
    </div>
  );
}

/** Shows children only once the visitor is signed in, and `loading` until we know. */
export function SignedIn({ loading, children }: { loading: ReactNode; children: ReactNode }) {
  useWarnAboutUnsavedEdits();
  return (
    <>
      <AuthLoading>{loading}</AuthLoading>
      <Unauthenticated>
        <GateScreen
          title="Sign in to run your tournament"
          body="Set up teams, run the auction and keep the score."
          action={
            <Button variant="ball" size="lg" asChild>
              <a href="/sign-in?again">Sign in</a>
            </Button>
          }
        />
      </Unauthenticated>
      <Authenticated>{children}</Authenticated>
    </>
  );
}
