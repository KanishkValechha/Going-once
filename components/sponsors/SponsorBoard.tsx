import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { nameFit } from '@/helpers/fit';
import { cn } from '@/lib/utils';

/** How much of the board's height the logo gets. */
const LOGO_HEIGHT = { large: 'h-[84%]', medium: 'h-[62%]', small: 'h-[56%]' };

/** One board: the whole logo on its own background colour. Until there is a logo, the name on white. */
export function SponsorBoard({
  name,
  size,
  logoUrl,
  logoColor = '#ffffff',
  className,
}: Pick<Sponsor, 'name' | 'size' | 'logoUrl' | 'logoColor'> & { className?: string }) {
  return (
    <div
      style={{ backgroundColor: logoColor }}
      className={cn('flex size-full items-center justify-center overflow-hidden [container-type:size]', className)}
    >
      {logoUrl ? (
        <img src={logoUrl} alt={name} className={cn('w-[84%] object-contain', LOGO_HEIGHT[size])} />
      ) : (
        <p
          style={nameFit(name)}
          className="heading px-[8%] text-center text-[min(2.5rem,30cqh,calc(var(--name-fit)*0.8))] text-ink"
        >
          {name}
        </p>
      )}
    </div>
  );
}

/** Shares a list out over as few rows as it needs, with about as many in each. */
export function inRows<T>(list: T[], most: number): T[][] {
  const count = Math.ceil(list.length / most);
  const start = (row: number) => Math.round((row * list.length) / count);
  return Array.from({ length: count }, (_, row) => list.slice(start(row), start(row + 1)));
}
