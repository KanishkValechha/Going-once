import { useQuery_experimental } from 'convex/react';
import type { FunctionReference, FunctionReturnType } from 'convex/server';
import type { Id } from '@/types';

/**
 * Loads something about a tournament, or nothing with 'skip'. With a wrong link this fails, which only counts once we
 * `found` the tournament.
 */
export function useTournamentDetail<
  Query extends FunctionReference<'query', 'public', { tournamentId: Id<'tournaments'> }>,
>(query: Query, id: Id<'tournaments'> | 'skip', found: boolean): FunctionReturnType<Query> | undefined {
  const result = useQuery_experimental({
    query: query as FunctionReference<'query', 'public', { tournamentId: Id<'tournaments'> }>,
    args: id === 'skip' ? 'skip' : { tournamentId: id },
  });
  if (found && result.status === 'error') throw result.error;
  return result.status === 'success' ? result.data : undefined;
}
