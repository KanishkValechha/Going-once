'use client';

import { useState } from 'react';
import { useMutation, usePaginatedQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { isFull, LIMITS } from '@/convex/lib/registration';
import { FormEditor } from '@/components/registration/FormEditor';
import { loadUnsavedEdits } from '@/components/registration/unsavedEdits';
import { ShareMessage } from '@/components/share/ShareButton';
import { ShareOptions } from '@/components/share/ShareOptions';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournament } from '@/components/shell/TournamentContext';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { attempt } from '@/helpers/errors';
import { formatDateTime, formatRupees } from '@/helpers/format';
import { shareRegistration } from '@/helpers/share';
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
  const { id } = useTournament();
  const create = useMutation(api.registrationForms.create);
  const [status, setStatus] = useState<Status>('pending');
  // Back to the form if it still has changes to save, so they aren't forgotten.
  const [editing, setEditing] = useState(() => loadUnsavedEdits(id) !== null);

  if (form === undefined) return <LoadingNote label="Loading sign-ups" />;
  if (form === null) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Let players sign themselves up"
        body="Share one link. Players fill in their details and pay the entry fee, and you approve who joins the pool."
        action={
          <Button
            onClick={() => {
              setEditing(true);
              void attempt(() => create({ tournamentId: id }), 'Could not set up the form');
            }}
          >
            Set up the form
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <FormStatus form={form} editing={editing} onEdit={setEditing} />
      {editing ? (
        <FormEditor key={form._id} form={form} />
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}

/** Whether people can sign up right now, and the buttons that change it. */
function FormStatus({ form, editing, onEdit }: { form: Form; editing: boolean; onEdit: (editing: boolean) => void }) {
  const { id, tournament } = useTournament();
  const setOpen = useMutation(api.registrationForms.setOpen);
  const [busy, setBusy] = useState(false);
  const now = useNow();

  const over = tournament.status === 'completed';
  const expired = form.closesAt !== undefined && form.closesAt < now;
  const signedUp = form.pendingCount + form.approvedCount;
  const problem = over
    ? 'This tournament is finished, so the form is closed.'
    : !form.isOpen
      ? 'Check the form, then open it to start taking players.'
      : expired
        ? 'The closing time has passed. Change it in the form to take more players.'
        : form.pendingCount >= LIMITS.pending
          ? 'Too many sign-ups are waiting. Review some to take more players.'
          : isFull(form)
            ? 'All spots are taken. Raise the player limit in the form to take more.'
            : null;

  async function toggle() {
    // Opening uses the saved settings, so a fee that isn't saved yet would let players in for free.
    if (!form.isOpen && loadUnsavedEdits(id)) {
      onEdit(true);
      toast.error('Save the form first. It has changes players won’t see yet.');
      return;
    }
    setBusy(true);
    await attempt(
      () => setOpen({ tournamentId: id, isOpen: !form.isOpen }),
      form.isOpen ? 'Could not close registration' : 'Could not open registration',
    );
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-semibold">
          <Badge variant={problem ? 'neutral' : 'positive'}>{problem ? 'Closed' : 'Open'}</Badge>
          {signedUp}
          {form.maxPlayers !== undefined && ` of ${form.maxPlayers}`} signed up
        </p>
        <p className="mt-1 text-muted-foreground">
          {problem ?? 'Anyone with the link can sign up. You approve who joins the pool.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!over && !form.isOpen && (
          <Button disabled={busy} onClick={() => void toggle()}>
            {busy ? 'Opening…' : 'Open registration'}
          </Button>
        )}
        {!over && form.isOpen && !expired && <ShareForm form={form} />}
        <Button variant="secondary" onClick={() => onEdit(!editing)}>
          {editing ? <ArrowLeft /> : <Pencil />} {editing ? 'Back to sign-ups' : 'Edit form'}
        </Button>
        {!over && form.isOpen && (
          <Button variant="ghost" disabled={busy} onClick={() => void toggle()} className="max-sm:-ml-4">
            {busy ? 'Closing…' : 'Close registration'}
          </Button>
        )}
      </div>
    </div>
  );
}

function ShareForm({ form }: { form: Form }) {
  const { id, tournament } = useTournament();
  const regenerate = useMutation(api.registrationForms.regenerateToken);
  const share = shareRegistration({ ...form, name: tournament.name });
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function reset() {
    const ok = await confirm({
      title: 'Reset the registration link?',
      body: 'The current link and QR code stop working straight away. You’ll need to share the new one.',
      action: 'Reset link',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    if (await attempt(() => regenerate({ tournamentId: id }), 'Could not reset the link')) {
      toast.success('Link reset. Share the new one.');
    }
    setBusy(false);
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <Share2 /> Share form
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registration link</DialogTitle>
          <DialogDescription>Players sign up here. They don’t need an account.</DialogDescription>
        </DialogHeader>
        <ShareMessage share={share} />
        {/* Keyed by the link, so a picture made with one that has been reset can't be sent. */}
        <ShareOptions key={form.token} share={share}>
          <Button variant="secondary" asChild>
            <a href={share.url} target="_blank" rel="noreferrer">
              <ExternalLink /> Open the form
            </a>
          </Button>
        </ShareOptions>
        <Button variant="ghost" disabled={busy} onClick={() => void reset()} className="self-start">
          <RefreshCw /> {busy ? 'Resetting…' : 'Reset link'}
        </Button>
      </DialogContent>
    </Dialog>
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
