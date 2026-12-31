import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { cn } from '@/lib/utils';

/** The space around a logo that brings its own background colour. */
const PADDING = 0.6;

/**
 * A logo on a white sheet. Wide and tall logos get about the same area, so no sponsor looks bigger than another. One
 * with its own background colour keeps it, as a card. `box` is the most room it may take, in `em`.
 */
export function SponsorLogo({
  sponsor: { name, logoUrl, logoColor = '#ffffff', logoRatio = 1 },
  box,
  isCard = logoColor !== '#ffffff',
}: {
  sponsor: Sponsor;
  box: [width: number, height: number];
  /** On a colour, a white logo needs its card too. */
  isCard?: boolean;
}) {
  const [width, height] = isCard ? box.map((side) => side - PADDING * 2) : box;
  const even = Math.sqrt(width * height * 0.55 * logoRatio);
  return (
    <span
      style={{ backgroundColor: logoColor, padding: isCard ? `${PADDING}em` : 0 }}
      className={cn('inline-flex shrink-0', isCard && 'rounded-[0.6em]')}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name}
          style={{ width: `${Math.min(even, width, height * logoRatio)}em`, aspectRatio: logoRatio }}
          className="max-w-none"
        />
      ) : (
        <span style={{ maxWidth: `${width}em` }} className="heading text-center leading-tight wrap-break-word text-ink">
          {name}
        </span>
      )}
    </span>
  );
}
