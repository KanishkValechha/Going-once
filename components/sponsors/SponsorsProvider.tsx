'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';

export type Sponsor = FunctionReturnType<typeof api.sponsors.live>[number];

const NONE: Sponsor[] = [];
const SponsorsContext = createContext<Sponsor[] | undefined>(NONE);

/** Gives the live page, the saved pictures and the posters below it the tournament's sponsors, the title sponsor first. */
export function SponsorsProvider({ sponsors, children }: { sponsors?: Sponsor[]; children: ReactNode }) {
  return <SponsorsContext.Provider value={sponsors}>{children}</SponsorsContext.Provider>;
}

export const useSponsors = () => useContext(SponsorsContext) ?? NONE;

/** For what says there are none, or saves a picture of them: it can't know before they are here. */
export const useSponsorsLoaded = () => useContext(SponsorsContext) !== undefined;
