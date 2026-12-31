'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';

export type Sponsor = FunctionReturnType<typeof api.sponsors.live>[number];

const NONE: Sponsor[] = [];
const SponsorsContext = createContext(NONE);

/** Gives the live page, the saved pictures and the posters below it the tournament's sponsors, largest first. */
export function SponsorsProvider({ sponsors = NONE, children }: { sponsors?: Sponsor[]; children: ReactNode }) {
  return <SponsorsContext.Provider value={sponsors}>{children}</SponsorsContext.Provider>;
}

export const useSponsors = () => useContext(SponsorsContext);
