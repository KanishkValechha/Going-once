'use client';

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAction, useMutation } from 'convex/react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import type { FormConfig } from '@/convex/lib/registration';
import { useShortcuts } from '@/components/auction/useShortcuts';
import { toFormConfig } from '@/components/registration/signupChoices';
import { readDraft } from '@/components/sport/RulesFields';
import { NewTournamentFrame } from '@/components/shell/Frames';
import { useConfirm } from '@/components/ui/confirm';
import { attempt } from '@/helpers/errors';
import { logoToSend } from '@/helpers/prepareCrest';
import { same } from '@/helpers/useEdits';
import { BLANK, loadAnswers, problemWith, startSending, storeAnswers, usualAnswer, type Answers } from './answers';
import { Picture } from './Picture';
import { Question } from './Question';
import { QuestionButtons } from './QuestionButtons';
import { useQuestions } from './useQuestions';

const NOT_TRIED = { step: '', times: 0 };

/** Asks for a new tournament one question at a time, then creates it. */
export function Questions({ userId }: { userId: Id<'users'> }) {
  const create = useMutation(api.tournaments.create);
  const saveLogo = useAction(api.kit.saveLogo);
  const confirm = useConfirm();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [answers, setAnswers] = useState(() => loadAnswers(userId));
  /** For a logo: `answers` can be from before it was read, and what was answered since then has to stay. */
  const latest = useRef(answers);
  const [busy, setBusy] = useState(false);
  // Each on its own, because the browser's Forward can reach the QR code while the logo is still being read.
  const [isReadingLogo, setIsReadingLogo] = useState(false);
  const [isReadingQr, setIsReadingQr] = useState(false);
  const isReading = isReadingLogo || isReadingQr;
  /** The question somebody tried to pass with a wrong answer, and how often. */
  const [tried, setTried] = useState(NOT_TRIED);
  const { steps, index, isTooSoon, goTo, rewind } = useQuestions(answers);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const usual = usualAnswer(step, answers);
  // An error is about the answer that was tried, so it is gone after a visit to another question.
  if (tried.times > 0 && tried.step !== step) setTried(NOT_TRIED);
  const tries = tried.step === step ? tried.times : 0;

  useEffect(() => {
    if (!form.current) return;
    if (tries > 0) focusProblem(form.current);
    else focusAnswer(form.current);
  }, [step, tries]);

  useShortcuts((key) => {
    if (key === 'enter') {
      goOn();
      return true;
    }
    const option = form.current?.querySelectorAll<HTMLInputElement>('input[type="radio"], input[type="checkbox"]')[
      Number(key) - 1
    ];
    option?.focus();
    option?.click();
    return option !== undefined;
  });

  function change(patch: Partial<Answers>) {
    // The answers are already on their way, or the page was closed while it was still reading a picture.
    if (busy || !form.current) return;
    save({ ...latest.current, ...patch });
  }

  function save(next: Answers) {
    latest.current = next;
    setAnswers(next);
    storeAnswers(userId, next);
  }

  function goOn() {
    if (busy || isReading || isTooSoon()) return;
    if (problemWith(step, answers)) return setTried({ step, times: tries + 1 });
    if (isLast) void finish(toFormConfig(answers.signup, answers.sport ?? 'other'));
    else goTo(index + 1);
  }

  /** Passes only this question, so nobody ends up with a tournament before they are done with it. */
  function skip(answer: Partial<Answers>) {
    save({ ...answers, ...answer });
    goTo(index + 1);
  }

  /** Without a `signupForm` the tournament gets none, for somebody who adds the players themselves. */
  async function finish(signupForm?: FormConfig) {
    setBusy(true);
    const endSending = startSending(userId, answers);
    const ok = await attempt(async () => {
      const id = await create({
        name: answers.name.trim(),
        sport: answers.sport ?? undefined,
        rules: readDraft(answers.rules),
        defaultBudget: Number(answers.purse),
        rosterSize: Number(answers.squad),
        minBidIncrement: Number(answers.bidStep),
        signupForm,
      });
      endSending(true);
      const { logo } = answers;
      if (logo) {
        // The tournament is there by now, so a logo that gets lost must not stop anybody.
        await attempt(
          async () => saveLogo({ tournamentId: id, ...(await logoToSend(logo)) }),
          'The logo couldn’t be saved. Add it again in Settings',
        );
      }
      toast.success(`${answers.name.trim()} is ready`);
      if (await rewind()) router.replace(`/admin/${id}`);
    }, 'Could not create the tournament');
    if (ok) return;
    endSending(false);
    setBusy(false);
  }

  async function close(event: MouseEvent) {
    if (same(answers, BLANK)) return;
    event.preventDefault();
    if (busy || isReading) return;
    const discard = await confirm({
      title: 'Discard your changes?',
      body: 'The tournament hasn’t been created yet.',
      action: 'Discard changes',
      destructive: true,
    });
    if (!discard) return;
    storeAnswers(userId, BLANK);
    if (await rewind()) router.replace('/admin');
  }

  return (
    <NewTournamentFrame onClose={(event) => void close(event)} picture={<Picture step={step} answers={answers} />}>
      <form
        ref={form}
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          goOn();
        }}
        // Holding Enter would run through every question.
        onKeyDown={(event) => event.key === 'Enter' && event.repeat && event.preventDefault()}
        className="flex flex-1 flex-col"
      >
        <Question
          key={step}
          step={step}
          number={index + 1}
          total={steps.length}
          answers={answers}
          change={change}
          isReading={step === 'name' ? isReadingLogo : isReadingQr}
          setIsReading={step === 'name' ? setIsReadingLogo : setIsReadingQr}
          problem={tries > 0 ? problemWith(step, answers) : null}
        />
        <QuestionButtons
          busy={busy}
          isReading={isReading}
          isLast={isLast}
          onBack={index > 0 ? () => goTo(index - 1) : undefined}
          onSkip={usual ? () => skip(usual) : undefined}
          onAddPlayersMyself={step === 'signup' ? () => void finish() : undefined}
        />
      </form>
    </NewTournamentFrame>
  );
}

/** Puts the cursor in the answer. Number fields wait, so a phone's keyboard doesn't hide the picture. */
function focusAnswer(form: HTMLFormElement) {
  const inputs = [...form.querySelectorAll('input')];
  const hasNumbers = inputs.some((input) => input.type === 'number');
  const answer = inputs.find((input) => input.checked) ?? (hasNumbers ? null : inputs[0]);
  // The picture above it comes first on a phone.
  window.scrollTo(0, 0);
  (answer ?? form.querySelector('h2'))?.focus({ preventScroll: true });
}

function focusProblem(form: HTMLFormElement) {
  const inputs = [...form.querySelectorAll('input')];
  const wrong =
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    inputs.find((input) => !input.value || !input.checkValidity());
  (wrong ?? inputs[0]).focus();
  // The buttons at the bottom of a small phone would cover it.
  form.querySelector('[id$="-error"]')?.scrollIntoView({ block: 'center' });
}
