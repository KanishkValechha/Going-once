'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { Pencil } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { SignupShare } from '@/components/registration/SignupShare';
import { signupProblem } from '@/components/registration/signupProblem';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { attempt } from '@/helpers/errors';
import { useNow } from '@/helpers/useNow';

/**
 * Shows the QR code players sign up with: `const { showQr, qr } = useSignupQr()`. The first time that also makes the form
 * and opens it. One that was closed since stays closed. Put `qr` where it stays on the page, because sign-ups change what
 * is around the button while people are still scanning.
 */
export function useSignupQr() {
  const { id } = useTournament();
  const create = useMutation(api.registrationForms.create);
  const form = useTournamentQuery(api.registrationForms.get);
  const [isShown, setIsShown] = useState(false);
  const focusedBefore = useRef<Element | null>(null);

  async function showQr() {
    focusedBefore.current = document.activeElement;
    setIsShown(true);
    if (form) return;
    const ok = await attempt(() => create({ tournamentId: id, open: true }), 'Could not make the QR code. Try again.');
    if (!ok) setIsShown(false);
  }

  return {
    showQr: () => void showQr(),
    qr: (
      <Dialog open={isShown} onOpenChange={setIsShown}>
        <DialogContent
          // Radix only gives focus back to a <DialogTrigger>, and this has none.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (focusedBefore.current instanceof HTMLElement) focusedBefore.current.focus();
          }}
        >
          <SignupQr />
        </DialogContent>
      </Dialog>
    ),
  };
}

function SignupQr() {
  const { id, tournament } = useTournament();
  const form = useTournamentQuery(api.registrationForms.get);
  const now = useNow();
  const signups = `/admin/${id}/squads?view=signups`;

  if (!form) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Sign-ups</DialogTitle>
          <DialogDescription className="sr-only">The QR code is on its way.</DialogDescription>
        </DialogHeader>
        <LoadingNote label="Making the QR code" />
      </>
    );
  }
  const problem = signupProblem(form, tournament.status === 'completed', now);
  if (problem) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Sign-ups are closed</DialogTitle>
          <DialogDescription>{problem}</DialogDescription>
        </DialogHeader>
        <Button asChild>
          <Link href={signups} prefetch>
            Go to sign-ups
          </Link>
        </Button>
      </>
    );
  }
  return (
    <SignupShare form={form}>
      <Button variant="secondary" asChild>
        <Link href={`${signups}&edit=form`} prefetch>
          <Pencil /> Add a fee or edit the form
        </Link>
      </Button>
    </SignupShare>
  );
}
