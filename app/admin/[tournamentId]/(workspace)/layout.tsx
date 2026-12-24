import type { ReactNode } from 'react';
import { TournamentHeader, TournamentTabBar } from '@/components/shell/TournamentNav';

/** Each page inside starts with a <Band>, which carries on from the blue header. Every tournament screen except the auction console, which takes the whole screen. */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <TournamentHeader />
      <main className="pb-28 md:pb-16">{children}</main>
      <TournamentTabBar />
    </>
  );
}
