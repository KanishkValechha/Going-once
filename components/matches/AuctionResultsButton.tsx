'use client';

import { useState } from 'react';
import { useConvex } from 'convex/react';
import { FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useSponsors, useSponsorsLoaded } from '@/components/sponsors/SponsorsProvider';
import { Button } from '@/components/ui/button';
import { attempt } from '@/helpers/errors';
import type { Id } from '@/types';

/** Downloads every squad, price and unsold player as a PDF. */
export function AuctionResultsButton({ tournamentId }: { tournamentId: Id<'tournaments'> }) {
  const convex = useConvex();
  const sponsors = useSponsors();
  const isReady = useSponsorsLoaded();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    const ok = await attempt(async () => {
      // The PDF library is large, so only fetch it when someone asks for one.
      const [summary, { downloadAuctionPdf }] = await Promise.all([
        convex.query(api.exports.auctionSummary, { tournamentId }),
        import('@/helpers/exportPdf'),
      ]);
      await downloadAuctionPdf(summary, sponsors);
    }, 'Could not make the PDF. Reload the page and try again.');
    setBusy(false);
    if (ok) toast.success('PDF saved');
  }

  return (
    <Button variant="secondary" disabled={busy || !isReady} onClick={() => void download()}>
      <FileDown /> {busy ? 'Saving…' : 'Save squads as PDF'}
    </Button>
  );
}
