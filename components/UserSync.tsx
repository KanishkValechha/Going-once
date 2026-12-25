'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useAction, useConvexAuth } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { createSharedCheck } from '@/helpers/sharedCheck';

/** A little longer than the server waits for WorkOS. It runs out when this browser has lost its connection. */
const shared = createSharedCheck<Id<'users'> | null>(15_000);

/** Asks the server to link this account to its invite. Null means there is no invite. */
export function useSyncUser() {
  const syncUser = useAction(api.users.syncUser);
  return useCallback(() => shared(() => syncUser()), [syncUser]);
}

/**
 * Syncs the authenticated WorkOS identity into the Convex `users` table once
 * per session. No-ops for unauthenticated visitors (e.g. the public /live screen).
 * A failure is silent here: `InvitedOnly` checks again for anyone it keeps out.
 */
export function UserSync() {
  const { isAuthenticated } = useConvexAuth();
  const syncUser = useSyncUser();
  const synced = useRef(false);
  // The form there doesn't need it, and `ConnectionNotice` takes any action on its way for the registration.
  const isRegistering = usePathname() === '/register';

  useEffect(() => {
    if (isAuthenticated && !isRegistering && !synced.current) {
      synced.current = true;
      void syncUser().catch(() => {
        synced.current = false;
      });
    }
  }, [isAuthenticated, isRegistering, syncUser]);

  return null;
}
