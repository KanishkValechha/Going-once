'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { FeeFields } from '@/components/registration/FeeFields';
import { FeePicture, FormPicture } from '@/components/registration/FormPicture';
import { feeProblem, NAME_AND_NUMBER, toFormConfig } from '@/components/registration/signupChoices';
import { SignupQuestions } from '@/components/registration/SignupQuestions';
import { useTournament } from '@/components/shell/TournamentContext';
import { useSport } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';
import { attempt } from '@/helpers/errors';

/** For a tournament without a sign-up form: the same questions as when it was created. */
export function MakeForm() {
  const { id, tournament } = useTournament();
  const sport = useSport();
  const create = useMutation(api.registrationForms.create);
  const [choices, setChoices] = useState(NAME_AND_NUMBER);
  const [showProblem, setShowProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const hasFee = choices.asks.includes('fee');

  async function make() {
    if (hasFee && feeProblem(choices)) return setShowProblem(true);
    setBusy(true);
    await attempt(
      () => create({ tournamentId: id, open: true, config: toFormConfig(choices, sport) }),
      'Could not make the form. Try again.',
    );
    setBusy(false);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-12">
      <div className="flex flex-col gap-4 rounded-2xl bg-court p-4 order-last lg:p-8">
        <FormPicture name={tournament.name} choices={choices} sport={sport} />
        {hasFee && <FeePicture name={tournament.name} choices={choices} hasTitle={false} />}
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void make();
        }}
      >
        {/* A change made while it is being sent would be lost. */}
        <fieldset disabled={busy} className="flex flex-col gap-5">
          <SignupQuestions
            question={
              <>
                <h2 className="heading text-2xl text-balance">What should players fill in?</h2>
                <p className="mt-1 mb-4 text-muted-foreground">
                  They sign up from a link you share, and you approve who joins. Name and mobile number are always
                  asked.
                </p>
              </>
            }
            sport={sport}
            value={choices}
            onChange={setChoices}
          />
          {hasFee && (
            <FeeFields
              value={choices}
              onChange={setChoices}
              isReading={isReading}
              setIsReading={setIsReading}
              showProblem={showProblem}
            />
          )}
          <Button type="submit" size="lg" disabled={hasFee && isReading} className="sm:self-start">
            {busy ? 'Making the form…' : 'Make the form and get the link'}
          </Button>
        </fieldset>
      </form>
    </div>
  );
}
