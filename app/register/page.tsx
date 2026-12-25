import { cache } from 'react';
import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { RegisterScreen } from '@/components/registration/RegisterScreen';

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

/** One fetch per request, shared by the metadata and the page. Null if it fails; the browser fetches it again. */
const loadForm = cache((token: string) => fetchQuery(api.registrationForms.publicForm, { token }).catch(() => null));

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const form = await loadForm(await tokenOf(props));
  if (!form) return { title: 'Player registration' };
  const title = `Sign up for ${form.tournamentName}`;
  const description = 'Fill in your details to join the player list. No sign-in.';
  return { title, description, openGraph: { title, description, images: '/opengraph-image.png' } };
}

export default async function RegisterPage(props: Props) {
  const token = await tokenOf(props);
  return <RegisterScreen token={token} initialForm={await loadForm(token)} />;
}
