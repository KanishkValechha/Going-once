import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { RegisterScreen } from '@/components/registration/RegisterScreen';

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async ({ searchParams }: Props) => {
  const { token } = await searchParams;
  return (Array.isArray(token) ? token[0] : token) ?? '';
};

/** The link gets dropped in group chats, so its preview and tab name the tournament. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const form = await fetchQuery(api.registrationForms.publicForm, { token: await tokenOf(props) }).catch(() => null);
  if (!form) return { title: 'Player registration' };
  const title = `Sign up for ${form.tournamentName}`;
  const description = 'Fill in your details to join the player list. No sign-in.';
  return { title, description, openGraph: { title, description, images: '/opengraph-image.png' } };
}

export default async function RegisterPage(props: Props) {
  return <RegisterScreen token={await tokenOf(props)} />;
}
