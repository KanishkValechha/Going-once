import { redirect } from 'next/navigation';
import { getSignInUrl, withAuth } from '@workos-inc/authkit-nextjs';

export async function GET() {
  const { user } = await withAuth();
  if (user) redirect('/admin');
  const authorizationUrl = await getSignInUrl();
  return redirect(authorizationUrl);
}
