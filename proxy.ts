import type { NextFetchEvent, NextRequest } from 'next/server';
import { authkitMiddleware } from '@workos-inc/authkit-nextjs';

const authkit = (mustSignIn: boolean) =>
  authkitMiddleware({
    eagerAuth: true,
    middlewareAuth: { enabled: mustSignIn, unauthenticatedPaths: [] },
    redirectUri:
      process.env.VERCEL_ENV === 'preview'
        ? `https://${process.env.VERCEL_BRANCH_URL}/callback`
        : process.env.VERCEL_ENV === 'production'
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/callback`
          : undefined,
  });

const organizers = authkit(true);
const everyone = authkit(false);

/** These go to sign-in first, so add any new private section here. Anything else is open, and a mistyped link says so. */
const PRIVATE = /^\/(admin|internal)(\/|$)/;

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return PRIVATE.test(request.nextUrl.pathname) ? organizers(request, event) : everyone(request, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
