import { Doc, Id } from '@/convex/_generated/dataModel';

export type Tournament = Doc<'tournaments'>;
export type Team = Doc<'teams'>;
export type Player = Doc<'players'>;

export type UserRole = 'admin' | 'member';
export type TournamentFormat = 'single_elimination' | 'round_robin' | 'double_round_robin' | 'groups_knockout';
/** Derived lifecycle stage shown across the portal (richer than raw status). */
export type TournamentPhase = 'setup' | 'auction' | 'live' | 'completed';
export type PlayerStatus = 'available' | 'sold' | 'unsold';

/** Team enriched with a resolved logo URL (as returned by team/auction queries). */
export type TeamWithLogo = Team & { logoUrl: string | null };
/** Player enriched with a resolved image URL. */
export type PlayerWithImage = Player & { imageUrl: string | null };

export type { Id };
