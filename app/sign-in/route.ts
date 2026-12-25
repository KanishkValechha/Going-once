import type { NextRequest } from 'next/server';
import { redirect } from 'next/navigation';
import { getSignInUrl, withAuth } from '@workos-inc/authkit-nextjs';

/**
 * Signed in already? Straight to the tournaments. `?again` always signs in from
 * scratch, for a session that has ended but whose cookie still looks good.
 */
export async function GET(request: NextRequest) {
  const { user } = await withAuth();
  if (user && !request.nextUrl.searchParams.has('again')) redirect('/admin');
  const authorizationUrl = await getSignInUrl();
  return redirect(authorizationUrl);
}
