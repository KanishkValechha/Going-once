import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { LiveScreen } from '@/components/live/LiveScreen';

type Props = { searchParams: Promise<{ token?: string | string[]; view?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const info = await fetchQuery(api.live.phase, { token: await tokenOf(props) }).catch(() => null);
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
  const { view } = await props.searchParams;
  return <LiveScreen token={await tokenOf(props)} startOnTable={view === 'table'} />;
}
