'use client';

import { ComponentProps, ReactNode, useCallback, useState } from 'react';
import { ConvexReactClient } from 'convex/react';
import { ConvexProviderWithAuth } from 'convex/react';
import { AuthKitProvider, useAuth, useAccessToken } from '@workos-inc/authkit-nextjs/components';
import { askForToken } from '@/helpers/accessToken';
import { UserSync } from './UserSync';
import { ConnectionNotice } from './shell/ConnectionNotice';

export function ConvexClientProvider({
  expectAuth,
  initialAuth,
  children,
}: {
  expectAuth: boolean;
  /** The session the server read, without its access token. */
  initialAuth: ComponentProps<typeof AuthKitProvider>['initialAuth'];
  children: ReactNode;
}) {
  const [convex] = useState(() => {
    return new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!, { expectAuth });
  });
  // By default AuthKit reloads the page when you come back to the tab and its check can't get through. A reload drops the
  // pictures picked on the sign-up form. A session that has ended is noticed below, when Convex needs a new token.
  return (
    <AuthKitProvider initialAuth={initialAuth} onSessionExpired={false}>
      <ConvexProviderWithAuth client={convex} useAuth={useAuthFromAuthKit}>
        <UserSync />
        {children}
        <ConnectionNotice />
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  );
}

function useAuthFromAuthKit() {
  const { user, loading: isLoading } = useAuth();
  const { getAccessToken, refresh } = useAccessToken();

  const isAuthenticated = !!user;

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken?: boolean } = {}): Promise<string | null> => {
      if (!user) {
        return null;
      }

      try {
        return await askForToken(forceRefreshToken ? refresh : getAccessToken);
      } catch (error) {
        console.error('Failed to get access token:', error);
        return null;
      }
    },
    [user, refresh, getAccessToken],
  );

  return {
    isLoading,
    isAuthenticated,
    fetchAccessToken,
  };
}
