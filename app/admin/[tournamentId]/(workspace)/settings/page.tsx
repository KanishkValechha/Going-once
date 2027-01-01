'use client';

import { DetailsForm } from '@/components/settings/DetailsForm';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { KitSettings } from '@/components/settings/KitSettings';
import { Members } from '@/components/settings/Members';
import { ResetLink } from '@/components/settings/ResetLink';
import { Sponsors } from '@/components/settings/Sponsors';
import { PageBody, TitleBand } from '@/components/shell/Band';
import { useTournament } from '@/components/shell/TournamentContext';
import { FormSection } from '@/components/ui/form-section';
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
        <FormSection title="Logo">
          <KitSettings />
        </FormSection>
        <FormSection title="Tournament">
          <DetailsForm />
        </FormSection>
        <div id="sponsors">
          <FormSection
            title="Sponsors"
            body="Their logos show on the live page, the sign-up page and the pictures you share."
          >
            <Sponsors />
          </FormSection>
        </div>
        <FormSection
          title="Organizers and scorers"
          body="Anyone here can run the auction and update match scores from their own phone."
        >
          <Members />
        </FormSection>
        <FormSection title="Live link">
          <ResetLink />
        </FormSection>
        <FormSection title="Finish">
          <FinishTournament />
        </FormSection>
      </PageBody>
    </>
  );
}
