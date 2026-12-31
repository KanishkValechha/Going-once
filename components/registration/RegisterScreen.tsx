'use client';

import { useState, type ReactNode } from 'react';
import { useAction, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { RegistrationForm, storeDraft, unconfirmedSubmission } from '@/components/registration/RegistrationForm';
import { Band, PageBody } from '@/components/shell/Band';
import { FullScreenSpinner, GateScreen } from '@/components/shell/Gate';
import { SponsorBoards } from '@/components/sponsors/SponsorBoards';
import { SponsorsProvider } from '@/components/sponsors/SponsorsProvider';
import { SportProvider } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { nameFit } from '@/helpers/fit';
import { formatDateTime, formatRupees } from '@/helpers/format';
import { useNow } from '@/helpers/useNow';

type PublicForm = NonNullable<FunctionReturnType<typeof api.registrationForms.publicForm>>;

/**
 * The public registration page: loads the form behind the link's token and
 * sends it in. `initialForm` is the server's copy, used to show what this page
 * is while a slow phone connects. The form itself waits for live settings.
 */
export function RegisterScreen({ token, initialForm }: { token: string; initialForm: PublicForm | null }) {
  const form = useQuery(api.registrationForms.publicForm, { token });
  const submit = useAction(api.registrations.submit);
  const now = useNow();
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const draftKey = `registration-draft:${token}`;
  // Sent, but the reply got lost. The server knows whether it arrived.
  const [lostId, setLostId] = useState(() => unconfirmedSubmission(draftKey));
  const receivedAs = useQuery(api.registrations.receivedAs, lostId ? { token, submissionId: lostId } : 'skip');
  const doneName = registeredName ?? receivedAs ?? null;
  const [hasStarted, setHasStarted] = useState(lostId !== null);

  function startOver() {
    storeDraft(draftKey, null);
    setRegisteredName(null);
    setLostId(null);
    setHasStarted(false);
  }

  if (form === undefined) {
    if (!initialForm?.isOpen || initialForm.isFull) return <FullScreenSpinner label="Opening the form" />;
    return (
      <Page form={initialForm}>
        <Spinner label="Opening the form" />
      </Page>
    );
  }
  if (doneName !== null) {
    return (
      <GateScreen
        title="You’re registered"
        body={`Thanks, ${doneName}. The organizer will check your details and add you to the player list.`}
        action={
          <Button variant="ball" size="lg" onClick={startOver}>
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

  // Don't pull the form away from someone who may have just paid, or whose sign-up may have gone through.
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

  return (
    <Page form={form} closes={form.closesAt !== undefined && `Closes ${formatDateTime(form.closesAt)}.`}>
      <RegistrationForm
        form={form}
        draftKey={draftKey}
        closedReason={closedReason}
        onStart={() => setHasStarted(true)}
        onSubmit={async (entry) => {
          try {
            setRegisteredName(await submit({ token, ...entry }));
          } catch (e) {
            if (!(e instanceof ConvexError)) setLostId(entry.submissionId);
            throw e;
          }
          window.scrollTo(0, 0);
        }}
      />
    </Page>
  );
}

/** The top of the page. `closes` is only known in the browser, since it depends on the player's time zone. */
function Page({ form, closes, children }: { form: PublicForm; closes?: string | false; children: ReactNode }) {
  const fee = form.feeAmount !== undefined ? `Entry fee ${formatRupees(form.feeAmount)}.` : 'Free entry.';
  return (
    <SportProvider sport={form.sport}>
      <SponsorsProvider sponsors={form.sponsors}>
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
          <p className="mt-3 text-lg text-white/90">
            {fee} {closes}
          </p>
        </Band>
        <SponsorBoards className="lg:[--sponsors:6rem]" />
        <main>
          <PageBody className="pb-12">{children}</PageBody>
        </main>
      </SponsorsProvider>
    </SportProvider>
  );
}
