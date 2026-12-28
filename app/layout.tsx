import type { Metadata, Viewport } from 'next';
import { Anybody, Sofia_Sans } from 'next/font/google';
import './globals.css';
import { ConvexClientProvider } from '@/components/ConvexClientProvider';
import { UnsavedEditsWarning } from '@/components/registration/unsavedEdits';
import { ConfirmProvider } from '@/components/ui/confirm';
import { Toaster } from '@/components/ui/sonner';
import { withAuth } from '@workos-inc/authkit-nextjs';

// One variable family for headlines (stretched wide) and figures (condensed).
const anybody = Anybody({
  variable: '--font-anybody',
  subsets: ['latin'],
  axes: ['wdth'],
});

// Compact and open at small sizes, so long team names fit on a phone.
const sofiaSans = Sofia_Sans({
  variable: '--font-body',
  subsets: ['latin'],
});

// The sign-in callback already names the public address, so link previews use it too.
const siteUrl = process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL('/', siteUrl) } : {}),
  title: { default: 'Going Once: host your whole sports tournament', template: '%s · Going Once' },
  description: 'Auction the players, draw the matches, score them from a phone and share one live link with everyone.',
  applicationName: 'Going Once',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f4cd6',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The token stays on the server. What is left saves the browser a request before it can load anything.
  const { accessToken, ...initialAuth } = await withAuth();
  return (
    <html lang="en" className={`${anybody.variable} ${sofiaSans.variable}`}>
      <body>
        <ConvexClientProvider expectAuth={!!accessToken} initialAuth={initialAuth}>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ConvexClientProvider>
        <UnsavedEditsWarning />
        <Toaster />
      </body>
    </html>
  );
}
