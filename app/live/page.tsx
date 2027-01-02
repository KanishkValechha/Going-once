import type { Metadata } from 'next';
import { withAuth } from '@workos-inc/authkit-nextjs';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { LiveScreen } from '@/components/live/LiveScreen';

type Props = { searchParams: Promise<{ token?: string | string[]; view?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

/** Usually takes a few hundredths of a second. Past this the page goes out without it and waits for the browser's own answer. */
const WAIT_MS = 500;
const soon = <T,>(answer: Promise<T>) =>
  Promise.race([answer.catch(() => undefined), new Promise<undefined>((done) => setTimeout(done, WAIT_MS))]);

/** Everything the page can show, asked for at once, so the stage it is at doesn't add another trip. */
async function loadLive(token: string) {
  const { accessToken } = await withAuth();
  const [board, ticker, bracket, kit, sponsors, scorer] = await Promise.all([
    soon(fetchQuery(api.auction.liveBoard, { token })),
    soon(fetchQuery(api.auction.liveTicker, { token })),
    soon(fetchQuery(api.live.bracket, { token })),
    soon(fetchQuery(api.kit.live, { token })),
    soon(fetchQuery(api.sponsors.live, { token })),
    // So the scoring buttons are there from the start instead of pushing the page down.
    accessToken ? soon(fetchQuery(api.live.scorerAccess, { token }, { token: accessToken })) : undefined,
  ]);
  return { board, ticker, bracket, kit, sponsors, scorer };
}

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const info = await fetchQuery(api.live.phase, { token: await tokenOf(props) }).catch(() => undefined);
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

// Always the same component, whatever the server found. A signed-in page is rendered again whenever its session is
// refreshed, and a different one would close the score pad.
export default async function LivePage(props: Props) {
  const token = await tokenOf(props);
  const { view } = await props.searchParams;
  return <LiveScreen key={token} token={token} startOnTable={view === 'table'} first={await loadLive(token)} />;
}
