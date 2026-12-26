'use client';

import { useEffect, useRef } from 'react';
export default function useRecordShortcut<T extends {
  id: string | number;
}>(records: T[], onOpen: (record: T) => void) {
  const callback = useRef(onOpen);
  callback.current = onOpen;
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get('record');
    if (!id) return;
    const record = records.find(row => String(row.id) === id);
    if (!record) return;
    callback.current(record);
    url.searchParams.delete('record');
    window.history.replaceState(null, '', url.pathname + url.search);
  }, [records]);
}
