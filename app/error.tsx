'use client';

import { GateScreen } from '@/components/shell/Gate';
import { Button } from '@/components/ui/button';

/** For the public pages. A full reload gets everything again and keeps the link's token. */
export default function PageError() {
  return (
    <GateScreen
      title="Something went wrong"
      body="This page didn’t load. Try again in a moment."
      action={
        <Button variant="ball" size="lg" onClick={() => window.location.reload()}>
          Try again
        </Button>
      }
    />
  );
}
