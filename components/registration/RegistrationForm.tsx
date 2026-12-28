'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Check, Copy, Download, ImagePlus, X } from 'lucide-react';
import { ConvexError } from 'convex/values';
import {
  answerField,
  findProblems,
  imagesAsked,
  problemIn,
  type AnswerInput,
  type CustomField,
  type FieldKey,
  type FormConfig,
  type Problem,
} from '@/convex/lib/registration';
import { RoleInput } from '@/components/sport/RoleInput';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { FormSection } from '@/components/ui/form-section';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { attempt } from '@/helpers/errors';
import { formatRupees } from '@/helpers/format';
import { compressImage } from '@/helpers/image';
import { buildUpiUri, qrPng } from '@/helpers/upi';

type RegistrationEntry = {
  submissionId: string;
  name: string;
  phone: string;
  role?: string;
  utr?: string;
  answers: AnswerInput[];
  photo?: ArrayBuffer;
  screenshot?: ArrayBuffer;
};

type Draft = {
  // Sent along so that trying again after a lost connection never signs someone up twice.
  submissionId: string;
  name: string;
  phone: string;
  role: string;
  utr: string;
  answers: Record<string, string[]>;
  // Images are too big to save, so remember they were there and ask for them again.
  hadPhoto: boolean;
  hadScreenshot: boolean;
  // Sent, but no answer came back, so it may have gone through.
  unconfirmed: boolean;
};
const newDraft = (): Draft => ({
  submissionId: crypto.randomUUID(),
  name: '',
  phone: '',
  role: '',
  utr: '',
  answers: {},
  hadPhoto: false,
  hadScreenshot: false,
  unconfirmed: false,
});

/**
 * Paying means switching to a UPI app, and phones often reload the page on the
 * way back. Keeping the typed answers for this tab means nobody has to start over.
 */
function loadDraft(key: string | undefined): Draft {
  try {
    const saved = key && sessionStorage.getItem(key);
    return { ...newDraft(), ...(saved ? (JSON.parse(saved) as Partial<Draft>) : {}) };
  } catch {
    return newDraft();
  }
}

/** The id of a saved form that was sent but never got its answer, if there is one. */
export function unconfirmedSubmission(draftKey: string): string | null {
  const draft = loadDraft(draftKey);
  return draft.unconfirmed ? draft.submissionId : null;
}

/** Answers belong to a question and its type, so one that turns into a tick box doesn't start out ticked. */
const answerKey = (field: CustomField) => `${field.id}:${field.type}`;

/** The control that answers a question. For several tick boxes or an image, it is the first one or the button. */
const controlId = (field: FieldKey) => `r-${field}`;
const FORM_ERROR = 'r-form-error';

/** The answers that can put a question right. The server knows people by name and phone together. */
const dependsOn = (field: FieldKey): FieldKey[] => (field === 'phone' ? ['name', 'phone'] : [field]);

/**
 * Take someone to the first of these questions on the form, or to the message by
 * the send button if it isn't about a question. Jumps instead of scrolling, so it lands
 * before a phone's keyboard opens and there is no motion to reduce.
 */
function goTo(fields: FieldKey[], notice: HTMLElement | null) {
  const ids = fields.map((field) => `#${CSS.escape(controlId(field))}`);
  const control = ids.length > 0 && document.querySelector<HTMLElement>(ids.join());
  if (!control) {
    document.getElementById(FORM_ERROR)?.scrollIntoView({ block: 'nearest' });
    return;
  }
  const box = (control.closest('[data-slot="field"]') ?? control).getBoundingClientRect();
  // Clear of anything that sticks to the top: what the page allows for, or this form's own notice if that is taller.
  const covered = notice ? parseFloat(getComputedStyle(notice).top) + notice.offsetHeight + 24 : 0;
  const top = Math.max(covered, parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
  // The keyboard takes up to half the screen.
  if (box.top < top || box.bottom > window.innerHeight / 2)
    window.scrollBy({ top: box.top - top, behavior: 'instant' });
  // Someone who pressed Enter is already in it. Without leaving first, a screen reader wouldn't read the message.
  if (document.activeElement === control) control.blur();
  // The browser may still scroll here, to keep the last question on the form above the keyboard.
  control.focus();
}

/** Drop saved picks the organizer has since removed. They'd be rejected, with no visible way to undo them. */
function stillOffered(values: string[] | undefined, options: string[] | undefined): string[] {
  return (values ?? []).filter((value) => !options?.length || options.includes(value));
}

export function storeDraft(key: string | undefined, draft: Draft | null) {
  if (!key) return;
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage can be blocked in private windows. The form still works without it.
  }
}

/** The sign-up form players fill in. Leave out `onSubmit` to show it as a preview. */
export function RegistrationForm({
  form,
  draftKey,
  closedReason,
  onStart,
  onSubmit,
}: {
  form: FormConfig & { tournamentName: string };
  draftKey?: string;
  closedReason?: string | null;
  onStart?: () => void;
  onSubmit?: (entry: RegistrationEntry) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => loadDraft(draftKey));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [screenshot, setScreenshot] = useState<Blob | null>(null);
  // Questions that were wrong at the last try. Each one stays marked until it is right.
  const [marked, setMarked] = useState<FieldKey[]>([]);
  // What only the server could find, such as a phone number that has already signed up.
  const [refused, setRefused] = useState<Problem | null>(null);
  // Questions answered again while the last try was still on its way.
  const changedSince = useRef(new Set<FieldKey>());
  const noticeBox = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(0);

  const role = stillOffered([draft.role], form.roleField.options)[0] ?? '';
  const answerTo = (field: CustomField) => stillOffered(draft.answers[answerKey(field)], field.options);
  const trackImage = (isLoading: boolean) => setImagesLoading((count) => count + (isLoading ? 1 : -1));

  useEffect(() => storeDraft(draftKey, draft), [draftKey, draft]);

  const { feeAmount, upiId } = form;
  const { mode: roleMode, options: roleOptions } = form.roleField;
  const asked = imagesAsked(form);
  const entry = {
    submissionId: draft.submissionId,
    name: draft.name,
    phone: draft.phone,
    role: role || undefined,
    utr: draft.utr || undefined,
    answers: form.customFields.map((field) => ({ fieldId: field.id, values: answerTo(field) })),
  };
  const check = () => findProblems(form, { ...entry, hasPhoto: !!photo, hasScreenshot: !!screenshot });

  const problems = marked.length > 0 ? check().filter(({ field }) => field && marked.includes(field)) : [];
  if (refused) problems.push(refused);
  const errorFor = (field: FieldKey) => problems.find((problem) => problem.field === field)?.message;
  const formError = problems.find(({ field }) => !field)?.message;

  function change(patch: Partial<Draft>, field?: FieldKey) {
    // Images finish loading later, so build on the newest draft, not the one from this render.
    setDraft((current) => ({ ...current, ...patch }));
    if (field) {
      changedSince.current.add(field);
      setRefused((current) => (current?.field && dependsOn(current.field).includes(field) ? null : current));
    }
    onStart?.();
  }
  function changePhoto(image: Blob | null) {
    setPhoto(image);
    change({ hadPhoto: image !== null }, 'photo');
  }
  function changeScreenshot(image: Blob | null) {
    setScreenshot(image);
    change({ hadScreenshot: image !== null }, 'screenshot');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!onSubmit || busy || imagesLoading > 0) return;
    const wrong = check().flatMap(({ field }) => field ?? []);
    // The server isn't asked again yet, so an answer it refused is still wrong.
    const stillRefused = wrong.length > 0 && refused?.field ? refused : null;
    // Drawn before focus moves, so a screen reader finds the message on the question it lands on.
    flushSync(() => {
      setMarked(wrong);
      setRefused(stillRefused);
    });
    if (wrong.length > 0) {
      goTo(stillRefused?.field ? [...wrong, stillRefused.field] : wrong, noticeBox.current);
      return;
    }
    setBusy(true);
    changedSince.current.clear();
    // Set before sending, since the page may reload before the answer arrives.
    change({ unconfirmed: true });
    try {
      await onSubmit({
        ...entry,
        photo: asked.photo ? await photo?.arrayBuffer() : undefined,
        screenshot: asked.screenshot ? await screenshot?.arrayBuffer() : undefined,
      });
      storeDraft(draftKey, null);
    } catch (e) {
      if (e instanceof ConvexError) {
        const { message, field } = problemIn(e);
        // It may be about an answer that has changed since, or a question the organizer has only just added.
        const hasChanged = !!field && dependsOn(field).some((key) => changedSince.current.has(key));
        const isHere = !!field && !hasChanged && !!document.getElementById(controlId(field));
        flushSync(() => {
          change({ unconfirmed: false });
          setRefused({ message, field: isHere ? field : undefined });
        });
        // Don't pull anyone away from what they are typing.
        if (!hasChanged) goTo(field ? [field] : [], noticeBox.current);
      }
    } finally {
      setBusy(false);
    }
  }

  // Their own lost try may have taken the last spot, so let them send it again and find out.
  const canSend = !closedReason || draft.unconfirmed;
  // The notice takes over, so an old refusal can't come back if the organizer makes room.
  if (!canSend && refused) setRefused(null);
  const notice = draft.unconfirmed
    ? !busy &&
      'We couldn’t confirm your registration. Check your connection and send it again. You won’t be registered twice.'
    : closedReason &&
      `${closedReason}${feeAmount !== undefined ? ' If you have already paid, contact the organizer.' : ''}`;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col">
      {notice && (
        // Stays in view, so nobody scrolls past it and pays, or misses that they need to send again.
        <p
          ref={noticeBox}
          role="alert"
          className="sticky top-[var(--below-notice,0.75rem)] z-10 mb-6 rounded-lg bg-warning-tint p-3 font-semibold text-warning shadow-float"
        >
          {notice}
        </p>
      )}
      {form.description && <p className="max-w-2xl wrap-break-word whitespace-pre-line">{form.description}</p>}

      <div className="divide-y divide-border">
        <FormSection title="Your details">
          <div className="flex flex-col gap-5">
            <Field htmlFor="r-name" label="Full name" error={errorFor('name')}>
              <Input
                id="r-name"
                {...invalidProps('r-name', errorFor('name'))}
                value={draft.name}
                onChange={(e) => change({ name: e.target.value }, 'name')}
                autoComplete="name"
                autoCapitalize="words"
              />
            </Field>
            <Field htmlFor="r-phone" label="Mobile number" error={errorFor('phone')}>
              <Input
                id="r-phone"
                {...invalidProps('r-phone', errorFor('phone'))}
                type="tel"
                value={draft.phone}
                onChange={(e) => change({ phone: e.target.value }, 'phone')}
                autoComplete="tel"
                placeholder="98765 43210"
              />
            </Field>
            {roleMode !== 'off' && (
              <Field
                htmlFor="r-role"
                label={<Question text="Playing role" required={roleMode === 'required'} />}
                error={errorFor('role')}
              >
                {roleOptions.length > 0 ? (
                  <Dropdown
                    id="r-role"
                    error={errorFor('role')}
                    value={role}
                    options={roleOptions}
                    required={roleMode === 'required'}
                    onChange={(role) => change({ role }, 'role')}
                  />
                ) : (
                  <RoleInput
                    id="r-role"
                    {...invalidProps('r-role', errorFor('role'))}
                    value={draft.role}
                    onChange={(e) => change({ role: e.target.value }, 'role')}
                  />
                )}
              </Field>
            )}
            {asked.photo && (
              <ImagePicker
                id="r-photo"
                label={<Question text="Your photo" required={form.photoMode === 'required'} />}
                error={errorFor('photo')}
                noun="photo"
                maxSide={800}
                image={photo}
                isLost={draft.hadPhoto && !photo}
                onChange={changePhoto}
                onStart={onStart}
                onLoading={trackImage}
              />
            )}
            {form.customFields.map((field) => (
              <CustomQuestion
                key={field.id}
                field={field}
                error={errorFor(answerField(field.id))}
                values={answerTo(field)}
                onChange={(values) =>
                  change({ answers: { ...draft.answers, [answerKey(field)]: values } }, answerField(field.id))
                }
              />
            ))}
          </div>
        </FormSection>

        {feeAmount !== undefined && upiId && (
          <FormSection title="Entry fee" body="Pay first, then finish registering here.">
            <div className="flex flex-col gap-5">
              <Payment
                amount={feeAmount}
                upiId={upiId}
                payeeName={form.payeeName}
                tournamentName={form.tournamentName}
              />
              {form.utrMode !== 'off' && (
                <Field
                  htmlFor="r-utr"
                  label={<Question text="UTR number" required={form.utrMode === 'required'} />}
                  error={errorFor('utr')}
                  hint="The 12-digit number in your UPI app’s payment details. It may be called UPI transaction ID or reference number."
                >
                  <Input
                    id="r-utr"
                    {...invalidProps('r-utr', errorFor('utr'))}
                    className="tabular-nums"
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft.utr}
                    onChange={(e) => change({ utr: e.target.value }, 'utr')}
                    placeholder="123456789012"
                  />
                </Field>
              )}
              {asked.screenshot && (
                <ImagePicker
                  id="r-screenshot"
                  label={<Question text="Payment screenshot" required={form.screenshotMode === 'required'} />}
                  error={errorFor('screenshot')}
                  noun="screenshot"
                  maxSide={1600}
                  image={screenshot}
                  isLost={draft.hadScreenshot && !screenshot}
                  onChange={changeScreenshot}
                  onStart={onStart}
                  onLoading={trackImage}
                />
              )}
            </div>
          </FormSection>
        )}

        {/* Once the form is closed or full, the notice at the top says so, and there is nothing left to send. */}
        {onSubmit && canSend && (
          <FormSection>
            <div className="flex flex-col gap-4">
              {formError && (
                <p id={FORM_ERROR} role="alert" className="rounded-lg bg-destructive-tint p-3 text-destructive">
                  {formError}
                </p>
              )}
              <Button
                type="submit"
                variant="ball"
                size="lg"
                className="sm:self-start"
                disabled={busy || imagesLoading > 0}
              >
                {busy ? 'Sending…' : imagesLoading > 0 ? 'Preparing image…' : 'Send registration'}
              </Button>
            </div>
          </FormSection>
        )}
      </div>
    </form>
  );
}

/** A question's label. Only the optional ones are marked, since most aren't. */
function Question({ text, required }: { text: string; required: boolean }) {
  return (
    <span className="min-w-0 wrap-break-word">
      {text}
      {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
    </span>
  );
}

function Dropdown({
  id,
  error,
  value,
  options,
  required,
  onChange,
}: {
  id: string;
  error: string | undefined;
  value: string;
  options: string[];
  required: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex gap-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} {...invalidProps(id, error)}>
          <SelectValue placeholder="Choose one" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!required && value && (
        <Button variant="ghost" onClick={() => onChange('')}>
          Clear
        </Button>
      )}
    </div>
  );
}

function CustomQuestion({
  field,
  error,
  values,
  onChange,
}: {
  field: CustomField;
  error: string | undefined;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const id = controlId(answerField(field.id));
  const value = values[0] ?? '';

  if (field.type === 'checkbox') {
    return (
      <div data-slot="field">
        <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 font-semibold">
          <Checkbox
            id={id}
            {...invalidProps(id, error)}
            checked={value !== ''}
            onCheckedChange={(on) => onChange(on === true ? ['yes'] : [])}
          />
          <Question text={field.label} required={field.required} />
        </label>
        {error && <FieldError id={id}>{error}</FieldError>}
        {field.helpText && <p className="text-[0.9375rem] text-muted-foreground">{field.helpText}</p>}
      </div>
    );
  }

  if (field.type === 'multiselect') {
    return (
      <fieldset data-slot="field" className="min-w-0">
        <legend className="mb-1.5 font-semibold">
          <Question text={field.label} required={field.required} />
        </legend>
        {field.options?.map((option, i) => (
          <label key={option} className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
            <Checkbox
              // The first box gets the focus, so the message is only read out there.
              {...(i === 0 && { id, ...invalidProps(id, error) })}
              aria-invalid={error ? true : undefined}
              checked={values.includes(option)}
              onCheckedChange={(on) =>
                onChange(on === true ? [...values, option] : values.filter((picked) => picked !== option))
              }
            />
            <span className="min-w-0 wrap-break-word">{option}</span>
          </label>
        ))}
        {error && (
          // Stays at the bottom of the screen while a long list runs on below it.
          <FieldError id={id} className="sticky bottom-0 bg-background pb-safe">
            {error}
          </FieldError>
        )}
        {field.helpText && <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">{field.helpText}</p>}
      </fieldset>
    );
  }

  const set = (next: string) => onChange(next ? [next] : []);
  return (
    <Field
      htmlFor={id}
      label={<Question text={field.label} required={field.required} />}
      error={error}
      hint={field.helpText && <span className="wrap-break-word">{field.helpText}</span>}
    >
      {field.type === 'select' ? (
        <Dropdown
          id={id}
          error={error}
          value={value}
          options={field.options ?? []}
          required={field.required}
          onChange={set}
        />
      ) : field.type === 'textarea' ? (
        // Scrolls inside, so a message under a long answer isn't far below the start of it.
        <Textarea
          className="max-h-[30svh]"
          id={id}
          {...invalidProps(id, error)}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          {...invalidProps(id, error)}
          type={field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );
}

function ImagePicker({
  id,
  label,
  error,
  noun,
  maxSide,
  image,
  isLost,
  onChange,
  onStart,
  onLoading,
}: {
  id: string;
  label: ReactNode;
  error: string | undefined;
  noun: 'photo' | 'screenshot';
  // Photos only ever show small. Screenshots have to stay readable.
  maxSide: number;
  image: Blob | null;
  // They picked one, then the page reloaded and dropped it.
  isLost: boolean;
  onChange: (image: Blob | null) => void;
  onStart?: () => void;
  // Submitting mid-load would quietly leave the image out, so the form waits for it.
  onLoading: (isLoading: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    onStart?.();
    setBusy(true);
    setFailed(false);
    onLoading(true);
    try {
      onChange(await compressImage(file, maxSide));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      onLoading(false);
    }
  }

  const lost = isLost && !busy ? `The page reloaded and lost your ${noun}. Add it again.` : undefined;
  const problem = failed ? (
    // Nobody pressed send, so focus isn't moving here to read it out.
    <span role="alert">That image couldn’t be opened. Try a JPG or PNG.</span>
  ) : (
    error && (lost ?? error)
  );
  return (
    // No `htmlFor`, because the label would replace the button's own words for a screen reader.
    <Field label={label}>
      <div className="flex flex-wrap items-center gap-2">
        {image && <Thumbnail image={image} />}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Button
          id={id}
          variant="secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
          {...invalidProps(id, problem)}
          className={problem ? 'border-destructive' : undefined}
        >
          <ImagePlus /> {busy ? 'Preparing image…' : image ? `Change ${noun}` : `Add ${noun}`}
        </Button>
        {image && (
          // Off while a replacement loads, or it would come back after being removed.
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setFailed(false);
              onChange(null);
            }}
          >
            <X /> Remove
          </Button>
        )}
      </div>
      {problem && <FieldError id={id}>{problem}</FieldError>}
      {lost && !problem && <p className="mt-1.5 font-semibold text-warning">{lost}</p>}
    </Field>
  );
}

function Thumbnail({ image }: { image: Blob }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(image);
    if (img.current) img.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return <img ref={img} alt="" className="mr-2 size-20 rounded-lg bg-surface-2 object-cover" />;
}

function Payment({
  amount,
  upiId,
  payeeName,
  tournamentName,
}: {
  amount: number;
  upiId: string;
  payeeName?: string;
  tournamentName: string;
}) {
  const uri = buildUpiUri({ upiId, payeeName: payeeName ?? tournamentName, amount, note: `${tournamentName} entry` });
  const qr = useMemo(() => qrPng(uri), [uri]);
  const [copied, setCopied] = useState(false);

  async function copyUpiId() {
    if (
      !(await attempt(
        () => navigator.clipboard.writeText(upiId),
        'Could not copy. Select the UPI ID and copy it instead.',
      ))
    )
      return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <img
        src={qr}
        alt={`UPI QR code to pay ${upiId}`}
        className="mx-auto size-56 shrink-0 rounded-lg border border-border sm:mx-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="figure text-4xl">{formatRupees(amount)}</p>
        <p className="min-w-0 wrap-break-word">
          {payeeName && <span className="block text-muted-foreground">to {payeeName}</span>}
          <span className="font-semibold break-all select-all">{upiId}</span>
        </p>
        <Button variant="secondary" onClick={() => void copyUpiId()}>
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy UPI ID'}
        </Button>
        <Button asChild variant="secondary">
          <a href={qr} download="upi-qr.png">
            <Download /> Save QR code
          </a>
        </Button>
        <p className="text-[0.9375rem] text-muted-foreground">
          On this phone? Copy the UPI ID, or save the QR code and open it from your UPI app’s scanner.
        </p>
      </div>
    </div>
  );
}
