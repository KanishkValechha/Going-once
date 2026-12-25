'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-nextjs/components';
import { api } from '@/convex/_generated/api';
import { GateScreen } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';
import { useSyncUser } from '@/components/UserSync';

/** Shows children only to people on the list, and `loading` until we know. Goes inside `<SignedIn>`. */
export function InvitedOnly({ loading, children }: { loading: ReactNode; children: ReactNode }) {
  const me = useQuery(api.users.currentUser);
  if (me === undefined) return loading;
  if (me === null) return <CheckInvite loading={loading} />;
  return children;
}

/**
 * No profile isn't a no yet: on a first sign-in the invite still has to be linked to the account. So this asks the
 * server, and only turns someone away on its answer. Once the invite is linked, `currentUser` lets them in.
 */
function CheckInvite({ loading }: { loading: ReactNode }) {
  const syncUser = useSyncUser();
  const { signOut, user } = useAuth();
  const [answer, setAnswer] = useState<'no' | 'failed'>();
  const [checking, setChecking] = useState(true);
  const [checkedAgain, setCheckedAgain] = useState(false);

  const ask = useCallback(
    () =>
      syncUser().then(
        (id) => (id ? 'yes' : 'no'),
        () => 'failed' as const,
      ),
    [syncUser],
  );
  const show = useCallback((result: 'yes' | 'no' | 'failed') => {
    // On a yes, keep waiting. The profile is on its way.
    if (result === 'yes') return;
    setAnswer(result);
    setChecking(false);
  }, []);

  useEffect(() => {
    void ask().then(show);
  }, [ask, show]);

  if (!answer) return loading;

  const failed = answer === 'failed';
  const again = async () => {
    if (checking) return;
    setChecking(true);
    show(await ask());
    setCheckedAgain(true);
  };

  return (
    <GateScreen
      title={failed ? 'We couldn’t check your invite' : 'You’re not on the list yet'}
      body={
        failed
          ? 'You may still be on the list. Check your connection, then try again.'
          : `Ask an organizer to add ${user?.email ?? 'your email'}, then check again.`
      }
      action={
        <>
          <div className="flex flex-wrap gap-3">
            {/* Not `disabled`, which would drop keyboard focus in the middle of a check. */}
            <Button
              variant="ball"
              size="lg"
              aria-disabled={checking}
              className="aria-disabled:pointer-events-none aria-disabled:bg-court-deep aria-disabled:text-white"
              onClick={() => void again()}
            >
              {checking ? 'Checking…' : failed ? 'Try again' : 'Check again'}
            </Button>
            <Button variant="on-court" size="lg" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
          {/* The screen often looks the same as before, so say that it did check. */}
          <p role="status" className="min-h-6">
            {checkedAgain &&
              !checking &&
              (failed
                ? 'Couldn’t check just now. Try again in a moment.'
                : 'Checked just now. You’re not on the list.')}
          </p>
        </>
      }
    />
  );
}
