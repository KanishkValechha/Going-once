import { useEffect } from 'react';

/**
 * Single-key shortcuts. Off while typing, while a dialog is
 * open, with a modifier held, and on key repeat. Space and Enter still press
 * whatever a keyboard user has tabbed to.
 */
export function useShortcuts(onKey: (key: string) => boolean) {
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input:not([type="radio"], [type="checkbox"]), textarea, select, [contenteditable="true"]'))
        return;
      const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
      if ((key === 'space' || key === 'enter') && target?.closest('button, a')) return;
      if (onKey(key)) e.preventDefault();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
}
