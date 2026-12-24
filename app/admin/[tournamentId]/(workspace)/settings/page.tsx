'use client';

import type { ReactNode } from 'react';
import { DetailsForm } from '@/components/settings/DetailsForm';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { Members } from '@/components/settings/Members';
import { ResetLink } from '@/components/settings/ResetLink';
import { PageBody, TitleBand } from '@/components/shell/Band';
import { useTournament } from '@/components/shell/TournamentContext';
import { SPORTS, describeRules, rulesOf } from '@/convex/lib/sports';

export default function SettingsPage() {
  const { tournament } = useTournament();
  const rules = describeRules(rulesOf(tournament).rules);
  return (
    <>
      <TitleBand
        title="Settings"
        detail={tournament.sport ? `${SPORTS[tournament.sport].label}. ${rules}.` : `${rules}.`}
      />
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
