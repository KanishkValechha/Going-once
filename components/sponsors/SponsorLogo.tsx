import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { fitLogo } from '@/helpers/logo';
import { cn } from '@/lib/utils';

/** A logo on a white sheet, no larger than `box`, which is in `em`. */
export function SponsorLogo({ sponsor, box }: { sponsor: Sponsor; box: [width: number, height: number] }) {
  const { name, logoUrl, logoColor, logoRatio } = sponsor;
  const { width, padding } = fitLogo(sponsor, box);
  if (!logoUrl)
    return (
      <span
        style={{ maxWidth: `${width}em` }}
        className="heading inline-flex shrink-0 text-center leading-tight wrap-break-word text-ink"
      >
        {name}
      </span>
    );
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
