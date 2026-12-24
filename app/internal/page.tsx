'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { FunctionReturnType } from 'convex/server';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { UserRole } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { attempt } from '@/helpers/errors';

export default function PeoplePage() {
  const users = useQuery(api.users.listUsers);
  const me = useQuery(api.users.currentUser);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="display text-3xl sm:text-4xl">People</h1>
        <p className="mt-2 text-muted-foreground">
          Members see the tournaments they’re added to. Admins see every tournament and this page.
        </p>
      </div>
      <InvitePerson />
      {users === undefined ? (
        <Spinner label="Loading people" />
      ) : (
        <Card className="divide-y divide-border">
          {users.map((u) => (
            <PersonRow key={u._id} user={u} isSelf={me?._id === u._id} />
          ))}
        </Card>
      )}
    </div>
  );
}

function RoleSelect({
  id,
  value,
  onChange,
  disabled,
  label,
}: {
  id?: string;
  value: UserRole;
  onChange: (role: UserRole) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as UserRole)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="member">Member</SelectItem>
        <SelectItem value="admin">Admin</SelectItem>
      </SelectContent>
    </Select>
  );
}

function InvitePerson() {
  const invite = useMutation(api.users.invite);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    const ok = await attempt(() => invite({ email: trimmed, role }), `Could not add ${trimmed}`);
    setBusy(false);
    if (ok) {
      toast.success(`${trimmed} added. They can sign in with that email.`);
      setEmail('');
      setRole('member');
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <form
        onSubmit={(e) => void submit(e)}
        className="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[1fr_9rem_auto]"
      >
        <Field label="Add someone by email" htmlFor="invite-email" className="col-span-2 sm:col-span-1">
          <Input
            id="invite-email"
            type="email"
            required
            autoComplete="off"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Role" htmlFor="invite-role">
          <RoleSelect id="invite-role" value={role} onChange={setRole} />
        </Field>
        <Button type="submit" disabled={busy || !email.trim()}>
          {busy ? 'Adding…' : 'Add person'}
        </Button>
      </form>
    </Card>
  );
}

type User = FunctionReturnType<typeof api.users.listUsers>[number];

function PersonRow({ user, isSelf }: { user: User; isSelf: boolean }) {
  const setUserRole = useMutation(api.users.setUserRole);
  const remove = useMutation(api.users.remove);
  const confirm = useConfirm();
  const who = user.name ?? user.email;

  async function removePerson() {
    const ok = await confirm({
      title: `Remove ${who}?`,
      body: 'They lose access to every tournament. The tournaments themselves stay.',
      action: 'Remove person',
      destructive: true,
    });
    if (ok) await attempt(() => remove({ userId: user._id }), `Could not remove ${who}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="flex items-center gap-2">
          <span className="truncate font-semibold">{who}</span>
          {isSelf && <Badge variant="court">You</Badge>}
          {!user.tokenIdentifier && <Badge variant="warning">Hasn’t signed in</Badge>}
        </p>
        {user.name && <p className="truncate text-[0.9375rem] text-muted-foreground">{user.email}</p>}
      </div>
      {!isSelf && (
        <>
          <div className="w-32">
            <RoleSelect
              label={`Role for ${who}`}
              value={user.role}
              onChange={(role) =>
                void attempt(() => setUserRole({ userId: user._id, role }), 'Could not change the role')
              }
            />
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${who}`}
            className="max-sm:ml-auto"
            onClick={() => void removePerson()}
          >
            <X className="size-5" />
          </Button>
        </>
      )}
    </div>
  );
}
