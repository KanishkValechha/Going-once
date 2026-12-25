import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { LiveScreen } from '@/components/live/LiveScreen';

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const info = await fetchQuery(api.live.phase, { token: await tokenOf(props) }).catch(() => null);
  const name = info && info.phase !== 'invalid' ? info.tournamentName : undefined;
  if (!name) return { title: 'Live' };
  const description = 'Bids, scores and the table as they happen. No sign-in.';
  return {
    title: name,
    description,
    openGraph: { title: `${name}, live`, description, images: '/opengraph-image.png' },
  };
}

export default async function LivePage(props: Props) {
  return <LiveScreen token={await tokenOf(props)} />;
}
