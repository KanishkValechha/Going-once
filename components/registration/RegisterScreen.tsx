'use client';

import { useState } from 'react';
import { useAction, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { RegistrationForm } from '@/components/registration/RegistrationForm';
import { Band, PageBody } from '@/components/shell/Band';
import { FullScreenSpinner, GateScreen } from '@/components/shell/Gate';
import { SportProvider } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';
import { nameFit } from '@/helpers/fit';
import { formatRupees } from '@/helpers/format';
import { useNow } from '@/helpers/useNow';

/** The public registration page: loads the form behind the link's token and sends it in. */
export function RegisterScreen({ token }: { token: string }) {
  const form = useQuery(api.registrationForms.publicForm, { token });
  const submit = useAction(api.registrations.submit);
  const now = useNow();
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const [hasStarted, setHasStarted] = useState(false);

  if (form === undefined) return <FullScreenSpinner label="Opening the form" />;
  if (registeredName !== null) {
    return (
      <GateScreen
        title="You’re registered"
        body={`Thanks, ${registeredName}. The organizer will check your details and add you to the player list.`}
        action={
          <Button variant="ball" size="lg" onClick={() => setRegisteredName(null)}>
            Register someone else
          </Button>
        }
      />
    );
  }
  if (form === null) {
    return (
      <GateScreen
        title="This link doesn’t work"
        body="It may have been replaced. Ask the organizer for the new registration link."
      />
    );
  }

  const isExpired = form.closesAt !== undefined && now > form.closesAt;
  const closedReason =
    !form.isOpen || isExpired ? 'Registration is closed.' : form.isFull ? 'All spots are taken.' : null;

  // Don't pull the form away from someone who may have just paid.
  if (closedReason && !hasStarted) {
    return (
      <GateScreen
        title={closedReason.slice(0, -1)}
        body={`${form.tournamentName} isn’t taking sign-ups right now.${
          form.feeAmount !== undefined ? ' If you have already paid, contact the organizer.' : ''
        }`}
      />
    );
  }

  const facts = [
    form.feeAmount !== undefined ? `Entry fee ${formatRupees(form.feeAmount)}.` : 'Free entry.',
    form.closesAt !== undefined &&
      `Closes ${new Date(form.closesAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`,
  ];

  return (
    <SportProvider sport={form.sport}>
      <header className="page-header relative z-10 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-18 max-w-6xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <Band>
        <p className="text-lg font-semibold">Player registration</p>
        <div className="@container mt-1 max-w-3xl sm:mt-2">
          <h1
            style={nameFit(form.tournamentName)}
            className="display text-[min(2.25rem,var(--name-fit))] sm:text-[min(3.75rem,var(--name-fit))]"
          >
            {form.tournamentName}
          </h1>
        </div>
        <p className="mt-3 text-lg text-white/90">{facts.filter(Boolean).join(' ')}</p>
      </Band>
      <main>
        <PageBody className="pb-12">
          <RegistrationForm
            form={form}
            draftKey={`registration-draft:${token}`}
            closedReason={closedReason}
            onStart={() => setHasStarted(true)}
            onSubmit={async (entry) => {
              await submit({ token, ...entry });
              setRegisteredName(entry.name.trim());
              setHasStarted(false);
              window.scrollTo(0, 0);
            }}
          />
        </PageBody>
      </main>
    </SportProvider>
  );
}
