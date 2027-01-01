import { v, type Infer } from 'convex/values';
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

/** What is printed on the shirt that a tournament's public pages wear. */
export const PATTERNS = ['sash', 'stripes', 'hoops', 'halves', 'chevrons'] as const;
export const patternValidator = v.union(...PATTERNS.map((pattern) => v.literal(pattern)));
export type Pattern = Infer<typeof patternValidator>;

/** What the browser found in a logo while cutting it out of its background. */
export const logoDetails = {
  /** Its width divided by its height, so it has its room before it loads. */
  ratio: v.number(),
  /** Its strongest colour as #rrggbb. Left out for a logo in black, white or grey. */
  color: v.optional(v.string()),
  /** The next strongest one, if it is clearly another colour. */
  trim: v.optional(v.string()),
};

const isColor = (color: string | undefined) => color === undefined || /^#[0-9a-f]{6}$/.test(color);

export const areLogoDetails = ({ ratio, color, trim }: { ratio: number; color?: string; trim?: string }) =>
  ratio > 0 && ratio < Infinity && isColor(color) && isColor(trim);

/** The browser saves a logo as WebP, or as PNG where it can't. Null for anything else. */
export function logoType(bytes: ArrayBuffer): 'image/png' | 'image/webp' | null {
  const head = String.fromCharCode(...new Uint8Array(bytes.slice(0, 12)));
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  return head.startsWith('RIFF') && head.endsWith('WEBP') ? 'image/webp' : null;
}

/** What the public pages need to dress up. The name fills in whatever isn't here (see helpers/kit). */
export async function kitOf(ctx: QueryCtx, tournament: Doc<'tournaments'>) {
  const pattern = tournament.pattern ?? null;
  if (!tournament.logo) return { logo: null, pattern };
  const { storageId, ...details } = tournament.logo;
  const url = await ctx.storage.getUrl(storageId);
  return { logo: url === null ? null : { url, ...details }, pattern };
}
