import { renderSVG } from 'uqr';
import { cn } from '@/lib/utils';

export function QrCode({ url, label, className }: { url: string; label: string; className?: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        'shrink-0 overflow-hidden rounded-lg border border-border bg-white p-1.5 [&>svg]:size-full',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 1, blackColor: '#0a1b3d' }) }}
    />
  );
}
