import { cache, Suspense } from 'react';
import type { Metadata } from 'next';
import { withAuth } from '@workos-inc/authkit-nextjs';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { LiveFrame, LiveScreen } from '@/components/live/LiveScreen';

type Props = { searchParams: Promise<{ token?: string | string[]; view?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

const HEAD_START_MS = 250;
const GIVE_UP_MS = 3000;
const sleep = (ms: number) => new Promise<undefined>((done) => setTimeout(done, ms));

/** Undefined if it fails or takes too long. The browser asks for the same thing itself, so it never has to wait for this. */
const orSkip = <T,>(answer: Promise<T>) => Promise.race([answer.catch(() => undefined), sleep(GIVE_UP_MS)]);

/** One fetch per request, shared by the metadata and the page. */
const loadPhase = cache((token: string) => orSkip(fetchQuery(api.live.phase, { token })));

/** Everything the page can show, asked for at once, so the stage it is at doesn't add another trip. */
async function loadLive(token: string) {
  const { accessToken } = await withAuth();
  const [info, board, ticker, bracket, scorer] = await Promise.all([
    loadPhase(token),
    orSkip(fetchQuery(api.auction.liveBoard, { token })),
    orSkip(fetchQuery(api.auction.liveTicker, { token })),
    orSkip(fetchQuery(api.live.bracket, { token })),
    // So the scoring buttons are there from the start instead of pushing the page down.
    accessToken ? orSkip(fetchQuery(api.live.scorerAccess, { token }, { token: accessToken })) : undefined,
  ]);
  return { info, board, ticker, bracket, scorer };
}

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const info = await loadPhase(await tokenOf(props));
  const name = info && info.phase !== 'invalid' ? info.tournamentName : undefined;
  if (!name) return { title: 'Live' };
  const over = info?.status === 'completed' || !!info?.champion;
  const description = over
    ? 'Every result and the final table. No sign-in.'
    : 'Bids, scores and the table as they happen. No sign-in.';
  const headline = info?.champion ? `${info.champion} won ${name}` : over ? `${name}, results` : `${name}, live`;
  return {
    title: name,
    description,
    openGraph: { title: headline, description, images: '/opengraph-image.png' },
  };
}

export default async function LivePage(props: Props) {
  const token = await tokenOf(props);
  const { view } = await props.searchParams;
  const loading = loadLive(token);
  const page = async () => <LiveScreen token={token} startOnTable={view === 'table'} first={await loading} />;
  // Usually a few hundredths of a second, so the page can go out whole. Past that, the top of it goes ahead.
  const ready = await Promise.race([page(), sleep(HEAD_START_MS)]);
  return ready ?? <Suspense fallback={<LiveFrame />}>{page()}</Suspense>;
}
