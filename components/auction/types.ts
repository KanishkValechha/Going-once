import type { FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';

export type ConsoleState = NonNullable<FunctionReturnType<typeof api.auction.consoleState>>;
export type ConsoleTeam = ConsoleState['teams'][number];
