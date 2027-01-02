import { useState, type ReactNode } from 'react';
import { CourtLines } from '@/components/brand/CourtLines';
import { Watermark } from '@/components/brand/Logo';
import { FeePicture, FormPicture } from '@/components/registration/FormPicture';
import { readDraft } from '@/components/sport/RulesFields';
import { setTarget } from '@/convex/lib/scoring';
import { SPORTS, describeRules, type Rules, type Sport } from '@/convex/lib/sports';
import { lineFit, nameFit } from '@/helpers/fit';
import { cn } from '@/lib/utils';
import { AuctionPicture } from './AuctionPicture';
import { BLANK, problemWith, sportDefaults, type Answers, type Step } from './answers';

/** What the answer means, on the blue side of the page. */
export function Picture({ step, answers }: { step: Step; answers: Answers }) {
  const { rules } = useLastUsable('rules', answers);
  const { purse, squad, bidStep } = useLastUsable('auction', answers);

  if (step === 'rules') return <RulesPicture rules={readDraft(rules)} />;
  if (step === 'auction') {
    return <AuctionPicture purse={Number(purse)} squad={Number(squad)} bidStep={Number(bidStep)} />;
  }
  if (step === 'signup' && answers.sport) {
    return <FormPicture name={answers.name.trim()} choices={answers.signup} sport={answers.sport} />;
  }
  if (step === 'fee') return <FeePicture name={answers.name.trim()} choices={answers.signup} />;
  return <NamePicture name={answers.name.trim()} asksSport={step === 'sport'} sport={answers.sport} />;
}

/**
 * The answers when this question last had a good one, so its picture stays put while a field is empty for a moment. After
 * a reload with a wrong one, that is what the sport comes with.
 */
function useLastUsable(step: Step, answers: Answers): Answers {
  const [usable, setUsable] = useState<Answers>(() => ({
    ...BLANK,
    ...(answers.sport && sportDefaults(answers.sport)),
  }));
  if (answers === usable || problemWith(step, answers) !== null) return usable;
  setUsable(answers);
  return answers;
}

/** The name as it is painted on the court, then the sport's own lines and what comes with it. */
function NamePicture({ name, asksSport, sport }: { name: string; asksSport: boolean; sport: Sport | null }) {
  return (
    <div
      className={cn('@container w-full self-center', !asksSport && 'max-lg:hidden')}
      style={nameFit(name || 'Your tournament')}
    >
      {asksSport && sport ? <CourtLines sport={sport} /> : <Watermark />}
      <p
        style={lineFit(name)}
        className={cn(
          'display line-clamp-3 text-[min(2rem,var(--name-fit))] leading-[1.2] lg:text-[min(4.5rem,var(--name-fit))]',
          !name && 'text-court-deep',
        )}
      >
        {name || 'Your tournament'}
      </p>
      {asksSport && <ComesWith sport={sport} />}
    </div>
  );
}

/** Always two lines on a phone, so the sports below don't move away from the finger that picks one. */
function ComesWith({ sport }: { sport: Sport | null }) {
  if (!sport) return <p className="mt-3 min-h-14 text-lg lg:invisible">Every sport comes with its usual rules.</p>;
  const { rules, squad, winPoints } = SPORTS[sport];
  return (
    <p className="mt-3 min-h-14 text-lg lg:mt-8 lg:text-2xl">
      <span className="block font-semibold">{describeRules(rules)}</span>
      <span className="block lg:mt-1">
        Squads of {squad}, {winPoints} points for a win
      </span>
    </p>
  );
}

function RulesPicture({ rules }: { rules: Rules }) {
  if (rules.kind === 'sets') return <SetsPicture rules={rules} />;
  if (rules.kind === 'innings') {
    return (
      <PictureText
        title={
          <>
            <span className="figure text-6xl lg:text-9xl">{rules.overs * 6}</span> balls a side
          </>
        }
        body={`Six in each over. An innings ends sooner if ${rules.wickets} ${rules.wickets === 1 ? 'wicket falls' : 'wickets fall'}.`}
      >
        <Overs count={rules.overs} />
      </PictureText>
    );
  }
  return (
    <PictureText
      title="Highest score wins"
      body="Goals, points or runs, whatever your game counts. A league match can end level."
    />
  );
}

/** One row of six balls for each over, in as many columns as they need. */
function Overs({ count }: { count: number }) {
  return (
    <div aria-hidden className="flex max-w-md flex-wrap gap-x-4 gap-y-2 lg:gap-x-6 lg:gap-y-3">
      {Array.from({ length: count }, (_, over) => (
        <span key={over} className="flex gap-0.75 lg:gap-1">
          {Array.from({ length: 6 }, (_, ball) => (
            <span
              key={ball}
              className={cn('rounded-full bg-white', count > 20 ? 'size-1 lg:size-1.5' : 'size-1.5 lg:size-2')}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

function SetsPicture({ rules }: { rules: Extract<Rules, { kind: 'sets' }> }) {
  const { bestOf, setPoints } = rules;
  const needed = Math.ceil(bestOf / 2);
  return (
    <PictureText
      title={needed === 1 ? 'Win the set, win the match' : `First to win ${needed} sets`}
      body={
        needed === 1
          ? `The first team on ${setPoints} takes it, two points ahead.`
          : `The first team on ${setPoints} takes a set, two points ahead. The outlined ${bestOf - needed === 1 ? 'one is' : 'ones are'} only played if needed.`
      }
    >
      <div aria-hidden className="flex gap-2 lg:gap-3">
        {Array.from({ length: bestOf }, (_, set) => (
          <span
            key={set}
            className={cn(
              'figure flex h-14 max-w-24 flex-1 items-center justify-center rounded-lg border-2 border-white text-3xl lg:h-24 lg:text-5xl',
              set < needed && 'bg-white text-court',
            )}
          >
            {setTarget(rules, set)}
          </span>
        ))}
      </div>
    </PictureText>
  );
}

function PictureText({ title, body, children }: { title: ReactNode; body: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col justify-center gap-3 lg:gap-7">
      <p className="heading text-2xl lg:text-4xl">{title}</p>
      {children}
      <p className="text-[0.9375rem] text-white/90 lg:text-lg">{body}</p>
    </div>
  );
}
