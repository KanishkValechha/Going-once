import { handleAuth } from '@workos-inc/authkit-nextjs';

// Anyone sent to sign in from a deeper page goes back to that page instead.
export const GET = handleAuth({ returnPathname: '/admin' });
