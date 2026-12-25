'use client';

import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';

export type WayInState = 'guest' | 'waiting' | 'member';

/**
 * Who is looking at the landing page. Starts from what the server read off the
 * cookie, so the right button is there from the first paint, then stays live.
 */
export function useWayIn(fromServer: WayInState): WayInState {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.currentUser, isAuthenticated ? {} : 'skip');
  if (me !== undefined) return me === null ? 'waiting' : 'member';
  return isLoading || isAuthenticated ? fromServer : 'guest';
}
