'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
type Panel = 'menu' | 'create' | 'search' | 'assistant' | 'password' | null;
const ShellContext = createContext<{ panel: Panel; open: (panel: Panel) => void }>({ panel: null, open: () => {} });

/** One place decides which overlay is showing, so two can never be open together. */
export function ShellProvider({ children }: { children: ReactNode }) {
  const [panel, open] = useState<Panel>(null);
  const pathname = usePathname();
  useEffect(() => open(current => current === 'assistant' ? current : null), [pathname]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open(current => current === 'search' ? null : 'search');
      } else if (event.key === 'Escape') open(current => current === 'menu' ? null : current);
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, []);
  return <ShellContext.Provider value={{ panel, open }}>{children}</ShellContext.Provider>;
}
export const useShell = () => useContext(ShellContext);
