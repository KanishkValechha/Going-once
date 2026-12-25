import { withAuth } from '@workos-inc/authkit-nextjs';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { Landing } from '@/components/landing/Landing';
import type { WayInState } from '@/components/landing/useWayIn';

/** Guests cost nothing. If the lookup fails, /admin sorts out who is really on the list. */
async function whoIsHere(): Promise<WayInState> {
  const { accessToken } = await withAuth();
  if (!accessToken) return 'guest';
  const me = await fetchQuery(api.users.currentUser, {}, { token: accessToken }).catch(() => undefined);
  return me === null ? 'waiting' : 'member';
}

export default async function Home() {
  return <Landing visitor={await whoIsHere()} />;
}
