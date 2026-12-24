'use client';

import { ReactNode, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAction, useQuery } from 'convex/react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { RegistrationForm } from '@/components/registration/RegistrationForm';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Wordmark } from '@/components/Wordmark';
import { useNow } from '@/helpers/useNow';

/** The public sign-up page: loads the form behind the link's token and submits it. */
export function RegisterScreen() {
  const token = useSearchParams().get('token') ?? '';
  const form = useQuery(api.registrationForms.publicForm, { token });
  const submit = useAction(api.registrations.submit);
  const now = useNow();
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const [hasStarted, setHasStarted] = useState(false);

  if (form === undefined) return <Spinner className="min-h-screen" />;
  if (registeredName !== null) {
    return (
      <Notice title="You're registered">
        <CheckCircle2 className="mx-auto mb-4 size-12 text-positive" />
        <p>Thanks, {registeredName}. The organizer will check your details and add you to the player list.</p>
        <Button variant="secondary" className="mt-6" onClick={() => setRegisteredName(null)}>
          Register another person
        </Button>
      </Notice>
    );
  }
  if (form === null) {
    return (
      <Notice title="Link not found">This registration link isn&apos;t valid. Ask the organizer for a new one.</Notice>
    );
  }

  const isExpired = form.closesAt !== undefined && now > form.closesAt;
  const closedReason =
    !form.isOpen || isExpired ? 'Registration is closed.' : form.isFull ? 'All spots are taken.' : null;

  // Don't pull the form away from someone who may have just paid.
  if (closedReason && !hasStarted) {
    return (
      <Notice title={form.tournamentName}>
        {closedReason} {form.feeAmount !== undefined && 'If you have already paid, contact the organizer.'}
      </Notice>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-[62px] items-center border-b border-border px-4">
        <Wordmark sub={null} />
      </header>
      <main className="mx-auto w-full max-w-[560px] flex-1 px-4 pb-16 pt-6">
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
      </main>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 px-6 text-center">
      <Wordmark size="lg" />
      <div className="max-w-sm">
        <h1 className="display mb-3 text-2xl">{title}</h1>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}
