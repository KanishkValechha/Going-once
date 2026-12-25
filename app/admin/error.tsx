'use client';

import Link from 'next/link';
import { GateScreen } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/helpers/errors';

export default function AdminError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <GateScreen
      title="Something went wrong"
      body={errorMessage(error, 'The page could not be loaded. Your data is safe.')}
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="ball" size="lg" onClick={reset}>
            Try again
          </Button>
          <Button variant="on-court" size="lg" asChild>
            <Link href="/admin">Your tournaments</Link>
          </Button>
        </div>
      }
    />
  );
}
