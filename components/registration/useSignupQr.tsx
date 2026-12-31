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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { attempt } from '@/helpers/errors';
import { useNow } from '@/helpers/useNow';

/**
 * Shows the QR code players sign up with: `const { showQr, qr } = useSignupQr()`. The first time that also makes the form
 * and opens it. One that was closed since stays closed. Put `qr` where it stays on the page, because sign-ups change what
 * is around the button while people are still scanning. The Sign-ups tab opens its own editor with `onEdit`. Everywhere
 * else the dialog links there.
 */
export function useSignupQr(onEdit?: () => void) {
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
            const opener = focusedBefore.current;
            // The button is gone once there is a form or somebody has signed up.
            const target = opener?.isConnected ? opener : document.querySelector('main');
            if (target instanceof HTMLElement) target.focus({ preventScroll: true });
          }}
        >
          <SignupQr onEdit={onEdit} />
        </DialogContent>
      </Dialog>
    ),
  };
}

function SignupQr({ onEdit }: { onEdit?: () => void }) {
  const { id, tournament } = useTournament();
  const form = useTournamentQuery(api.registrationForms.get);
  const now = useNow();
  const signups = `/admin/${id}/squads?view=signups`;

  if (!form) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Sign-up QR code</DialogTitle>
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
        <DialogClose asChild>
          <Button asChild>
            <Link href={signups} prefetch>
              Go to sign-ups
            </Link>
          </Button>
        </DialogClose>
      </>
    );
  }
  const editLabel = (
    <>
      <Pencil /> Add a fee or edit the form
    </>
  );
  return (
    <SignupShare form={form}>
      <DialogClose asChild>
        {onEdit ? (
          <Button variant="secondary" onClick={onEdit}>
            {editLabel}
          </Button>
        ) : (
          <Button variant="secondary" asChild>
            <Link href={`${signups}&edit=form`} prefetch>
              {editLabel}
            </Link>
          </Button>
        )}
      </DialogClose>
    </SignupShare>
  );
}
