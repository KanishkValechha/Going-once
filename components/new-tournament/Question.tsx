import type { ReactNode } from 'react';
import { RulesFields } from '@/components/sport/RulesFields';
import { FeeFields } from '@/components/registration/FeeFields';
import { SignupQuestions } from '@/components/registration/SignupQuestions';
import { SportPicker } from '@/components/sport/SportPicker';
import { FieldError, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { KitProvider } from '@/components/kit/KitProvider';
import { LogoField } from '@/components/kit/LogoField';
import { AuctionFields } from './AuctionFields';
import { kitOfAnswers, sportDefaults, type Answers, type Step } from './answers';

type Ask = {
  step: Step;
  answers: Answers;
  change: (patch: Partial<Answers>) => void;
  isReading: boolean;
  setIsReading: (isReading: boolean) => void;
  /** Why the answer can't be used, once somebody has tried to go on with it. */
  problem: string | null;
};

/** Only where the question alone isn't enough. */
const HINT: Partial<Record<Step, string>> = {
  name: 'You can change this and everything after it later, in Settings.',
  sport: 'It sets the scoring and the size of a squad.',
  rules: 'The usual rules. Change what’s different.',
  auction: 'No auction, or not sure yet? Skip this. You can set it later.',
  signup: 'They sign up from a link you share. Name and mobile number are always asked.',
};

function titleOf(step: Step, { sport }: Answers): string {
  if (step === 'name') return 'What’s your tournament called?';
  if (step === 'sport') return 'What are you playing?';
  if (step === 'rules') return sport === 'other' ? 'How do you keep score?' : 'How long is a match?';
  if (step === 'auction') return 'How much can each team spend?';
  return step === 'signup' ? 'What should players fill in?' : 'What’s the entry fee?';
}

/** One question, with where it comes in the row of them. */
export function Question({ number, total, ...ask }: Ask & { number: number; total: number }) {
  const { step, answers } = ask;
  const title = (
    <>
      <span className="mb-1.5 block font-sans text-base font-semibold tracking-normal text-muted-foreground [font-stretch:100%]">
        Step {number} of {total}
      </span>
      {titleOf(step, answers)}
    </>
  );
  return (
    <div className="flex-1 animate-rise pb-4 short:pb-2 lg:flex-none lg:pb-0">
      <div aria-hidden className="mb-4 flex gap-1.5 lg:mb-6 short:mb-2.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < number ? 'bg-court' : 'bg-surface-2')} />
        ))}
      </div>
      <Answer {...ask} title={title} />
    </div>
  );
}

function Heading({ children, step }: { children: ReactNode; step: Step }) {
  const hint = HINT[step];
  return (
    <div className="mb-4 lg:mb-5 short:mb-3">
      <h2 tabIndex={-1} className="heading text-[1.75rem] text-balance outline-none sm:text-4xl short:text-2xl">
        {children}
      </h2>
      {hint && <p className="mt-2 text-muted-foreground sm:text-lg short:mt-1">{hint}</p>}
    </div>
  );
}

function Answer({ step, answers, change, isReading, setIsReading, problem, title }: Ask & { title: ReactNode }) {
  if (step === 'name') {
    return (
      <>
        <Heading step={step}>
          <label htmlFor="new-name">{title}</label>
        </Heading>
        <Input
          id="new-name"
          autoComplete="off"
          enterKeyHint="next"
          value={answers.name}
          onChange={(e) => change({ name: e.target.value })}
          placeholder="Riverside Premier League"
          className="h-14 px-4 text-xl font-semibold lg:h-16 lg:text-2xl"
          {...invalidProps('new-name', problem)}
        />
        {problem && <FieldError id="new-name">{problem}</FieldError>}
        <p className="mt-5 mb-2 font-semibold short:mt-3">
          Logo <span className="font-normal text-muted-foreground">(optional)</span>
        </p>
        <KitProvider kit={kitOfAnswers(answers)}>
          <LogoField
            onPick={(logo) => change({ logo })}
            onRemove={() => change({ logo: null })}
            busy={isReading}
            setBusy={setIsReading}
          />
        </KitProvider>
      </>
    );
  }
  if (step === 'auction') {
    return (
      <>
        <Heading step={step}>{title}</Heading>
        <AuctionFields answers={answers} change={change} showProblem={problem !== null} />
      </>
    );
  }
  if (step === 'fee') {
    return (
      <>
        <Heading step={step}>{title}</Heading>
        <FeeFields
          value={answers.signup}
          onChange={(signup) => change({ signup })}
          isReading={isReading}
          setIsReading={setIsReading}
          showProblem={problem !== null}
        />
      </>
    );
  }
  const heading = <Heading step={step}>{title}</Heading>;
  return (
    <>
      {step === 'sport' && (
        <SportPicker
          question={heading}
          value={answers.sport}
          onChange={(sport) => change({ ...sportDefaults(sport), signup: { ...answers.signup, roles: null } })}
        />
      )}
      {step === 'signup' && answers.sport && (
        <SignupQuestions
          hasKeys
          sport={answers.sport}
          question={heading}
          value={answers.signup}
          onChange={(signup) => change({ signup })}
        />
      )}
      {step === 'rules' && answers.sport && (
        <>
          {heading}
          <RulesFields sport={answers.sport} value={answers.rules} onChange={(rules) => change({ rules })} />
        </>
      )}
      {/* These have no single control to tie the message to, so it is read out as it appears. */}
      <div role="alert">{problem && <FieldError id="question">{problem}</FieldError>}</div>
    </>
  );
}
