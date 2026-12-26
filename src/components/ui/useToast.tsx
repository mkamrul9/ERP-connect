'use client';

import { useCallback, useEffect, useState } from 'react';

/** A short confirmation message. Render the returned element once on the page. */
export default function useToast() {
  const [message, setMessage] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [message]);
  const show = useCallback((text: string) => setMessage({ text }), []);
  return { show, toast: message && <div className="toast-message" role="status">{message.text}</div> };
}
