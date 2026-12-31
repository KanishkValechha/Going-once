'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { ShareMessage } from '@/components/share/ShareButton';
import { ShareOptions } from '@/components/share/ShareOptions';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { attempt } from '@/helpers/errors';
import { shareRegistration } from '@/helpers/share';
import { signupProblem } from '@/helpers/signupProblem';
import { useNow } from '@/helpers/useNow';

/** Inside a dialog: the QR code players sign up with, and every way to send the link. The form can close while it is up. */
export function SignupShare({ form }: { form: Doc<'registrationForms'> }) {
  const { id, tournament } = useTournament();
  const regenerate = useMutation(api.registrationForms.regenerateToken);
  const share = shareRegistration({ ...form, name: tournament.name });
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const problem = signupProblem(form, tournament.status === 'completed', useNow());

  async function reset() {
    const ok = await confirm({
      title: 'Reset the registration link?',
      body: 'The current link and QR code stop working straight away. You’ll need to share the new one.',
      action: 'Reset link',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    if (await attempt(() => regenerate({ tournamentId: id }), 'Could not reset the link')) {
      toast.success('Link reset. Share the new one.');
    }
    setBusy(false);
  }

  if (problem) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Sign-ups are closed</DialogTitle>
          <DialogDescription>{problem}</DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button>Done</Button>
        </DialogClose>
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Sign-up QR code</DialogTitle>
        <DialogDescription>Players scan the code or tap the link. You approve who joins.</DialogDescription>
      </DialogHeader>
      <ShareMessage share={share} />
      {/* Keyed by the link, so a picture made with one that has been reset can't be sent. */}
      <ShareOptions key={form.token} share={share}>
        <Button variant="secondary" asChild>
          <a href={share.url} target="_blank" rel="noreferrer">
            <ExternalLink /> Open the form
          </a>
        </Button>
      </ShareOptions>
      <Button variant="ghost" disabled={busy} onClick={() => void reset()} className="-ml-4 self-start">
        <RefreshCw /> {busy ? 'Resetting…' : 'Reset link'}
      </Button>
    </>
  );
}
