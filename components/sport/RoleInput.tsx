'use client';

import { useId, type ComponentProps } from 'react';
import { useSport } from '@/components/sport/SportProvider';
import { Input } from '@/components/ui/input';
import { SPORTS } from '@/convex/lib/sports';

/** A role box that suggests this sport's positions but takes anything. */
export function RoleInput(props: ComponentProps<typeof Input>) {
  const list = useId();
  const { roles } = SPORTS[useSport()];
  return (
    <>
      <Input autoComplete="off" list={roles.length > 0 ? list : undefined} {...props} />
      {roles.length > 0 && (
        <datalist id={list}>
          {roles.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      )}
    </>
  );
}
