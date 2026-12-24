'use client';

import type { ReactNode } from 'react';
import { DetailsForm } from '@/components/settings/DetailsForm';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { Members } from '@/components/settings/Members';
import { ResetLink } from '@/components/settings/ResetLink';
import { Band, PageBody } from '@/components/shell/Band';

export default function SettingsPage() {
  return (
    <>
      <Band>
        <h1 className="display text-4xl sm:text-6xl">Settings</h1>
      </Band>
      <PageBody className="divide-y divide-border *:first:pt-0">
        <Section title="Tournament">
          <DetailsForm />
        </Section>
        <Section
          title="Organizers and scorers"
          body="Anyone here can run the auction and update match scores from their own phone."
        >
          <Members />
        </Section>
        <Section title="Live link">
          <ResetLink />
        </Section>
        <Section title="Finish">
          <FinishTournament />
        </Section>
      </PageBody>
    </>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 py-8 lg:grid-cols-[18rem_1fr] lg:gap-12 lg:py-10">
      <div>
        <h2 className="heading text-2xl">{title}</h2>
        {body && <p className="mt-1 text-muted-foreground">{body}</p>}
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}
