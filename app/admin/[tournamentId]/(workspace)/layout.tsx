import type { ReactNode } from 'react';
import { TournamentHeader, TournamentTabBar } from '@/components/shell/TournamentNav';

/** Every tournament screen except the auction console, which takes the whole screen. */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <TournamentHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 sm:pt-8 md:pb-16">{children}</main>
      <TournamentTabBar />
    </>
  );
}
