'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { bibFor, type BibColor } from '@/helpers/bibs';

type TeamLike = { _id: string; name: string; logoUrl?: string | null };
export type TeamIdentity = { id: string; name: string; logoUrl: string | null; bib: BibColor };

type Lookup = { byId: Map<string, TeamIdentity>; byName: Map<string, TeamIdentity> };

const TeamsContext = createContext<Lookup>({ byId: new Map(), byName: new Map() });

/**
 * Gives every team below it a fixed bib colour (by its position in the list)
 * and its logo, so a team looks the same in the auction, the matches and the
 * table. Pass teams in creation order, as every query returns them.
 */
export function TeamsProvider({ teams, children }: { teams: TeamLike[] | undefined; children: ReactNode }) {
  const lookup = useMemo<Lookup>(() => {
    const byId = new Map<string, TeamIdentity>();
    const byName = new Map<string, TeamIdentity>();
    (teams ?? []).forEach((t, i) => {
      const identity = { id: t._id, name: t.name, logoUrl: t.logoUrl ?? null, bib: bibFor(i) };
      byId.set(t._id, identity);
      byName.set(t.name, identity);
    });
    return { byId, byName };
  }, [teams]);
  return <TeamsContext.Provider value={lookup}>{children}</TeamsContext.Provider>;
}

/** Look a team up by id, falling back to its name (some live payloads only carry names). */
export function useTeamIdentity(id?: string | null, name?: string | null): TeamIdentity | null {
  const { byId, byName } = useContext(TeamsContext);
  return (id ? byId.get(id) : undefined) ?? (name ? byName.get(name) : undefined) ?? null;
}
