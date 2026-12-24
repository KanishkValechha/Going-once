'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Sport } from '@/convex/lib/sports';

const SportContext = createContext<Sport>('other');

/** Tells everything below which sport is being played, down to the court lines. */
export function SportProvider({ sport, children }: { sport: Sport | undefined; children: ReactNode }) {
  return <SportContext.Provider value={sport ?? 'other'}>{children}</SportContext.Provider>;
}

export const useSport = () => useContext(SportContext);
