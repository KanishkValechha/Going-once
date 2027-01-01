import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { nameWidth } from '@/helpers/fit';
import { fitLogo } from '@/helpers/logo';
import { cn } from '@/lib/utils';

/** A logo on a white sheet, no larger than `box`, which is in `em`. */
export function SponsorLogo({ sponsor, box }: { sponsor: Sponsor; box: [width: number, height: number] }) {
  const { name, logoUrl, logoColor, logoRatio } = sponsor;
  const { width, padding } = fitLogo(sponsor, box);
  if (!logoUrl) {
    // Smaller when its longest word is wider than the box.
    const size = Math.min(1, width / Math.max(...name.split(' ').map(nameWidth)));
    return (
      <span
        style={{ fontSize: `${size}em`, maxWidth: `${width / size}em` }}
        className="heading block text-center leading-tight text-ink"
      >
        {name}
      </span>
    );
  }
  return (
    <span
      style={{ backgroundColor: logoColor, padding: `${padding}em` }}
      className={cn('inline-flex shrink-0', padding > 0 && 'rounded-[0.6em]')}
    >
      <img
        src={logoUrl}
        alt={name}
        style={{ width: `${width - padding * 2}em`, aspectRatio: logoRatio }}
        className="max-w-none"
      />
    </span>
  );
}
