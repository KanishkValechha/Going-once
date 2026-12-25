'use client';

import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';

export type WayInState = 'guest' | 'waiting' | 'member';

/**
 * Who is looking at the landing page. Reads as a guest until we know better, so
 * the sign-in button is there from the first paint.
 */
export function useWayIn(): WayInState {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.currentUser, isAuthenticated ? {} : 'skip');
  if (!isAuthenticated || me === undefined) return 'guest';
  return me === null ? 'waiting' : 'member';
}
