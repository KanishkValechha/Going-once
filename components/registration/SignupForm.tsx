'use client';

import { useState, type ReactNode } from 'react';
import { useMutation } from 'convex/react';
import { Pencil, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { SignupShare } from '@/components/registration/SignupShare';
import { loadUnsavedEdits } from '@/components/registration/unsavedEdits';
import { BrandIcon } from '@/components/share/BrandIcon';
import { QrCode } from '@/components/share/QrCode';
import { useTournament } from '@/components/shell/TournamentContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { attempt } from '@/helpers/errors';
import { shareLinks, shareRegistration } from '@/helpers/share';
import { signupProblem } from '@/helpers/signupProblem';
import { useNow } from '@/helpers/useNow';

type Form = Doc<'registrationForms'>;

/** The sign-up form in one line, the same on Home and under Sign-ups. What it asks is behind "Edit the form". */
export function SignupForm({ form, onEdit }: { form: Form; onEdit: () => void }) {
  const { tournament } = useTournament();
  const problem = signupProblem(form, tournament.status === 'completed', useNow());
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <h2 className="heading text-2xl">Sign-up form</h2>
          <Badge variant={problem ? 'neutral' : 'positive'}>{problem ? 'Closed' : 'Open'}</Badge>
        </div>
        <p className="mt-1 text-muted-foreground">
          {problem ??
            `${form.pendingCount + form.approvedCount}${form.maxPlayers === undefined ? '' : ` of ${form.maxPlayers}`} signed up`}
        </p>
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
        {!problem && <ShareFormButton />}
        {!form.isOpen && tournament.status !== 'completed' && <OpenOrCloseForm form={form} onEdit={onEdit} />}
        <EditFormButton onEdit={onEdit} />
      </div>
    </section>
  );
}

function EditFormButton({ onEdit, variant = 'secondary' }: { onEdit: () => void; variant?: 'secondary' | 'on-court' }) {
  return (
    <Button variant={variant} onClick={onEdit}>
      <Pencil /> Edit the form
    </Button>
  );
}

export function OpenOrCloseForm({ form, onEdit }: { form: Form; onEdit: () => void }) {
  const { id } = useTournament();
  const setOpen = useMutation(api.registrationForms.setOpen);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    // Opening uses the saved settings, so a fee that isn't saved yet would let players in for free.
    if (!form.isOpen && loadUnsavedEdits(id)) {
      onEdit();
      toast.error('Save the form first. It has changes players won’t see yet.');
      return;
    }
    setBusy(true);
    await attempt(
      () => setOpen({ tournamentId: id, isOpen: !form.isOpen }),
      form.isOpen ? 'Could not close the form' : 'Could not open the form',
    );
    setBusy(false);
  }

  return (
    <Button variant={form.isOpen ? 'secondary' : 'default'} disabled={busy} onClick={() => void toggle()}>
      {form.isOpen ? 'Close the form' : 'Open the form'}
    </Button>
  );
}

/**
 * Goes around everything with a Share button for the form. The first sign-up replaces those buttons, and the QR code has to
 * stay open for whoever scans it next.
 */
export function ShareFormDialog({ form, children }: { form: Form | null | undefined; children: ReactNode }) {
  return (
    <Dialog>
      {children}
      {form && (
        <DialogContent
          // Radix then moves on to the Share button, unless that went away when the form closed.
          onCloseAutoFocus={() => document.querySelector('main')?.focus({ preventScroll: true })}
        >
          <SignupShare form={form} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function ShareFormButton({ variant }: { variant?: 'on-court' }) {
  return (
    <DialogTrigger asChild>
      <Button variant={variant}>
        <Share2 /> Share
      </Button>
    </DialogTrigger>
  );
}

/** On blue, until the first player signs up: WhatsApp and the QR code, with nothing to open first. */
export function InvitePlayers({ form, onEdit }: { form: Form; onEdit: () => void }) {
  const { tournament } = useTournament();
  const share = shareRegistration({ ...form, name: tournament.name });
  return (
    <div className="flex w-full gap-5 max-sm:flex-col sm:items-center sm:gap-7">
      <div className="flex flex-col gap-2 sm:w-72">
        <Button asChild size="lg" className="bg-whatsapp text-ink hover:bg-whatsapp-deep">
          <a href={shareLinks(share).whatsapp} target="_blank" rel="noreferrer">
            <BrandIcon name="whatsapp" className="size-[1.35em]" /> Send on WhatsApp
          </a>
        </Button>
        <div className="flex gap-2 *:flex-1">
          <ShareFormButton variant="on-court" />
          <EditFormButton onEdit={onEdit} variant="on-court" />
        </div>
      </div>
      <QrCode url={share.url} label={`QR code for ${share.title}`} className="mx-auto size-44 sm:mx-0" />
    </div>
  );
}
