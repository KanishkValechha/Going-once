'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { attempt } from '@/helpers/errors';

/** Swaps the live link for a new one, for when it reached the wrong people. */
export function ResetLink() {
  const { id } = useTournament();
  const regenerate = useMutation(api.tournaments.regenerateViewerToken);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function reset() {
    const ok = await confirm({
      title: 'Reset the live link?',
      body: 'The current link and QR code stop working straight away. You’ll need to share the new one.',
      action: 'Reset link',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    if (await attempt(() => regenerate({ tournamentId: id }), 'Could not reset the link')) {
      toast.success('Link reset. Share the new one.');
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-muted-foreground">Stops the current link and QR code, and makes new ones.</p>
      <Button variant="secondary" disabled={busy} onClick={() => void reset()}>
        <RefreshCw /> {busy ? 'Resetting…' : 'Reset link'}
      </Button>
    </div>
  );
}
