'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { kitStyle, type Kit } from '@/helpers/kit';

const KitContext = createContext<Kit | null>(null);

/** Dresses everything inside it in a tournament's kit: what is court blue takes the colour of the cloth. */
export function KitProvider({ kit, className, children }: { kit: Kit; className?: string; children: ReactNode }) {
  return (
    <KitContext.Provider value={kit}>
      <div style={kitStyle(kit)} className={className}>
        {children}
      </div>
    </KitContext.Provider>
  );
}

export function useKit(): Kit {
  const kit = useContext(KitContext);
  if (!kit) throw new Error('useKit must be used inside a KitProvider');
  return kit;
}
