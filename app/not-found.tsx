import type { Metadata } from 'next';
import Link from 'next/link';
import { withAuth } from '@workos-inc/authkit-nextjs';
import { GateScreen } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Page not found' };

export default async function NotFound() {
  const { user } = await withAuth();
  return (
    <GateScreen
      title="We can’t find that page"
      body="Check the address for a typo, or ask whoever sent you the link to send it again."
      action={
        <Button variant="ball" size="lg" asChild>
          {user ? <Link href="/admin">Your tournaments</Link> : <Link href="/">Go to the home page</Link>}
        </Button>
      }
    />
  );
}
