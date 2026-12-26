'use client';

import { useEffect } from 'react';
export default function useCreateShortcut(open: (value: boolean) => void) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('create') === '1') {
      open(true);
      url.searchParams.delete('create');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }, [open]);
}
