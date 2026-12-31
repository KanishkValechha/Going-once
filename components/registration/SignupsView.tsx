'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, usePaginatedQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { ArrowLeft, Check, Copy, Phone, RotateCcw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { FormEditor } from '@/components/registration/FormEditor';
import { MakeForm } from '@/components/registration/MakeForm';
import { InvitePlayers, OpenOrCloseForm, ShareFormDialog, SignupForm } from '@/components/registration/SignupForm';
import { loadUnsavedEdits } from '@/components/registration/unsavedEdits';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournament } from '@/components/shell/TournamentContext';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Segmented } from '@/components/ui/segmented';
import { attempt } from '@/helpers/errors';
import { formatDateTime, formatRupees } from '@/helpers/format';
import { signupProblem } from '@/helpers/signupProblem';
import { useNow } from '@/helpers/useNow';

type Form = Doc<'registrationForms'>;
type Status = Doc<'registrations'>['status'];
type Registration = FunctionReturnType<typeof api.registrations.list>['page'][number];

const EMPTY: Record<Status, string> = {
  pending: 'Nobody is waiting for you right now.',
  approved: 'Nobody has been approved yet.',
  rejected: 'Nobody has been rejected.',
};

/** Players who signed themselves up: share the form, check who applied, and edit what it asks. */
export function SignupsView({ form }: { form: Form | null | undefined }) {
  const { id, tournament } = useTournament();
  const asked = useSearchParams().get('edit');
  // Back to the form if it still has changes to save, so they aren't forgotten.
  const [editing, setEditing] = useState(() => asked === 'form' || loadUnsavedEdits(id) !== null);
  const now = useNow();

  if (form === undefined) return <LoadingNote label="Loading sign-ups" />;
  const isOver = tournament.status === 'completed';
  if (form === null) {
    return isOver ? (
      <p className="py-8 text-center text-muted-foreground">
        This tournament is finished. It didn’t have a sign-up form.
      </p>
    ) : (
      // The roles it starts with belong to the sport.
      <MakeForm key={tournament.sport} />
    );
  }
  if (editing) {
    return (
      <div>
        <Button variant="ghost" onClick={() => setEditing(false)} className="-ml-4">
          <ArrowLeft /> Back to sign-ups
        </Button>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="heading text-2xl">Edit the form</h2>
          {!isOver && <OpenOrCloseForm form={form} onEdit={() => setEditing(true)} />}
        </div>
        <FormEditor key={form._id} form={form} />
      </div>
    );
  }
  const isUnused = signupProblem(form, isOver, now) === null && form.pendingCount + form.approvedCount === 0;
  return (
    <ShareFormDialog form={form}>
      {isUnused ? (
        <FirstInvite form={form} onEdit={() => setEditing(true)} />
      ) : (
        <div className="flex flex-col gap-8">
          <SignupForm form={form} onEdit={() => setEditing(true)} />
          <SignupsToCheck form={form} />
        </div>
      )}
    </ShareFormDialog>
  );
}

/** The way to share the form, instead of empty lists. They come back once someone was rejected, so that can be undone. */
function FirstInvite({ form, onEdit }: { form: Form; onEdit: () => void }) {
  const { results: rejected } = usePaginatedQuery(
    api.registrations.list,
    { tournamentId: form.tournamentId, status: 'rejected' },
    { initialNumItems: 1 },
  );
  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl bg-court p-5 text-white sm:p-8">
        <h2 className="heading text-3xl">Invite your players</h2>
        <p className="mt-2 mb-6 text-lg text-white/90">You approve who joins.</p>
        <InvitePlayers form={form} onEdit={onEdit} />
      </section>
      {rejected.length > 0 && <SignupsToCheck form={form} />}
    </div>
  );
}

function SignupsToCheck({ form }: { form: Form }) {
  const [status, setStatus] = useState<Status>('pending');
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Show sign-ups"
        value={status}
        onChange={setStatus}
        options={[
          { value: 'pending', label: 'To review', count: form.pendingCount },
          { value: 'approved', label: 'Approved', count: form.approvedCount },
          { value: 'rejected', label: 'Rejected' },
        ]}
      />
      <SignupList key={status} status={status} />
    </div>
  );
}

function SignupList({ status }: { status: Status }) {
  const { id } = useTournament();
  const {
    results,
    status: loading,
    loadMore,
  } = usePaginatedQuery(api.registrations.list, { tournamentId: id, status }, { initialNumItems: 30 });

  if (loading === 'LoadingFirstPage') return <LoadingNote label="Loading sign-ups" />;
  if (results.length === 0 && loading === 'Exhausted') {
    return <p className="py-8 text-center text-muted-foreground">{EMPTY[status]}</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {results.map((registration) => (
          <SignupCard key={registration._id} registration={registration} />
        ))}
      </div>
      {loading !== 'Exhausted' && (
        <Button
          variant="secondary"
          className="self-center"
          disabled={loading === 'LoadingMore'}
          onClick={() => loadMore(30)}
        >
          Show more
        </Button>
      )}
    </div>
  );
}

function SignupCard({ registration: r }: { registration: Registration }) {
  const approve = useMutation(api.registrations.approve);
  const reject = useMutation(api.registrations.reject);
  const remove = useMutation(api.registrations.remove);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const args = { registrationId: r._id };

  async function run(change: () => Promise<null>, done: string, failed: string) {
    setBusy(true);
    if (await attempt(change, failed)) toast.success(done);
    setBusy(false);
  }
  const accept = () => run(() => approve(args), `${r.name} is in the pool`, `Could not approve ${r.name}`);

  async function removeForGood() {
    const ok = await confirm({
      title: `Delete ${r.name}’s sign-up?`,
      body: 'Their details, photo and payment screenshot are gone for good.',
      action: 'Delete sign-up',
      destructive: true,
    });
    if (ok) await run(() => remove(args), 'Sign-up deleted', 'Could not delete the sign-up');
  }

  async function copyUtr() {
    if (
      await attempt(
        () => navigator.clipboard.writeText(r.utr ?? ''),
        'Could not copy. Select the UTR and copy it instead.',
      )
    ) {
      toast.success('UTR copied');
    }
  }

  return (
    <Card role="article" aria-label={r.name} className="flex flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <AvatarImage src={r.photoUrl} name={r.name} className="size-14 text-xl" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-semibold wrap-break-word">{r.name}</h3>
          {r.role && <p className="wrap-break-word text-muted-foreground">{r.role}</p>}
          <p className="tabular-nums">{r.phone}</p>
          <p className="text-[0.9375rem] text-muted-foreground">{formatDateTime(r._creationTime)}</p>
        </div>
        <Button variant="secondary" size="icon" asChild>
          <a href={`tel:+91${r.phone}`} aria-label={`Call ${r.name}`}>
            <Phone />
          </a>
        </Button>
      </div>

      {(r.feeAmount !== undefined || r.utr) && (
        <div className="flex items-center gap-3 border-t border-border pt-4">
          {r.screenshotUrl && (
            <a href={r.screenshotUrl} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg">
              <img
                loading="lazy"
                src={r.screenshotUrl}
                alt={`Payment screenshot from ${r.name}`}
                className="h-20 w-14 rounded-lg border border-input object-cover"
              />
            </a>
          )}
          <div className="min-w-0 flex-1">
            {r.feeAmount !== undefined && <p className="figure text-xl">{formatRupees(r.feeAmount)}</p>}
            {r.utr ? (
              <p className="tabular-nums">
                <span className="text-muted-foreground">UTR</span>{' '}
                <span className="font-semibold break-all">{r.utr}</span>
              </p>
            ) : (
              <p className="font-semibold text-warning">
                {r.screenshotUrl ? 'No UTR. Check the screenshot.' : 'No payment proof given.'}
              </p>
            )}
          </div>
          {r.utr && (
            <Button variant="ghost" size="icon" aria-label="Copy UTR" onClick={() => void copyUtr()}>
              <Copy />
            </Button>
          )}
        </div>
      )}

      {r.answers.length > 0 && (
        <dl className="flex flex-col gap-2.5 border-t border-border pt-4">
          {r.answers.map((answer) => (
            <div key={answer.fieldId}>
              <dt className="text-[0.9375rem] wrap-break-word text-muted-foreground">{answer.label}</dt>
              <dd className="wrap-break-word whitespace-pre-line">{answer.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {r.status === 'pending' && (
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={busy} onClick={() => void accept()}>
            <Check /> Approve
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => reject(args), `${r.name} rejected`, `Could not reject ${r.name}`)}
          >
            <X /> Reject
          </Button>
        </div>
      )}
      {r.status === 'rejected' && (
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => void accept()}>
            <RotateCcw /> Approve after all
          </Button>
          <Button variant="destructive-quiet" disabled={busy} onClick={() => void removeForGood()}>
            <Trash2 /> Delete
          </Button>
        </div>
      )}
    </Card>
  );
}
