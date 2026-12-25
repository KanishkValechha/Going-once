'use client';

import { useState, type FormEvent } from 'react';
import { useMutation } from 'convex/react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/types';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { attempt } from '@/helpers/errors';

/** Everyone who can run this tournament and keep its scores. */
export function Members() {
  const { id } = useTournament();
  const members = useTournamentQuery(api.tournaments.listMembers);
  const addMember = useMutation(api.tournaments.addMember);
  const removeMember = useMutation(api.tournaments.removeMember);
  const confirm = useConfirm();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    const ok = await attempt(() => addMember({ tournamentId: id, email: trimmed }), `Could not add ${trimmed}`);
    setBusy(false);
    if (ok) {
      setEmail('');
      toast.success(`${trimmed} added. They can sign in with that email.`);
    }
  }

  async function removeOne(userId: Id<'users'>, who: string) {
    const ok = await confirm({
      title: `Remove ${who}?`,
      body: 'They can no longer run the auction or update scores here.',
      action: 'Remove person',
      destructive: true,
    });
    if (ok) await attempt(() => removeMember({ tournamentId: id, userId }), `Could not remove ${who}`);
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={(e) => void add(e)}>
        <Field label="Add someone by email" htmlFor="member-email">
          <div className="flex gap-2">
            <Input
              id="member-email"
              type="email"
              required
              autoComplete="off"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy ? 'Adding…' : 'Add'}
            </Button>
          </div>
        </Field>
      </form>
      {members === undefined ? (
        <LoadingNote label="Loading people" />
      ) : (
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.membershipId} className="flex min-h-14 items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{m.name ?? m.email}</p>
                {m.name && <p className="truncate text-[0.9375rem] text-muted-foreground">{m.email}</p>}
                {m.pending && <p className="text-[0.9375rem] text-warning">Hasn’t signed in yet</p>}
              </div>
              {m.isCreator ? (
                <Badge>Created it</Badge>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${m.email}`}
                  onClick={() => void removeOne(m.userId, m.name ?? m.email)}
                >
                  <X className="size-5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
