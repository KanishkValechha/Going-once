'use client';

import type { ReactNode } from 'react';
import { DetailsForm } from '@/components/settings/DetailsForm';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { Members } from '@/components/settings/Members';
import { ResetLink } from '@/components/settings/ResetLink';
import { Card } from '@/components/ui/card';

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="display text-3xl sm:text-4xl">Settings</h1>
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
    </div>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return (
    <Card className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[15rem_1fr] lg:gap-10">
      <div>
        <h2 className="heading text-xl">{title}</h2>
        {body && <p className="mt-1 text-muted-foreground">{body}</p>}
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </Card>
  );
}
