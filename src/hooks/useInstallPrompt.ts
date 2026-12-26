'use client';

import { useEffect, useState } from 'react';
let saved: any = null;

/** The browser offers installation once, early, so the offer is kept until someone asks for it. */
export default function useInstallPrompt() {
  const [offer, setOffer] = useState<any>(saved);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(matchMedia('(display-mode: standalone)').matches || Boolean((navigator as any).standalone));
    const keep = (event: Event) => {
      event.preventDefault();
      saved = event;
      setOffer(event);
    };
    const done = () => setInstalled(true);
    addEventListener('beforeinstallprompt', keep);
    addEventListener('appinstalled', done);
    return () => {
      removeEventListener('beforeinstallprompt', keep);
      removeEventListener('appinstalled', done);
    };
  }, []);
  return { installed, prompt: offer ? () => void offer.prompt() : null };
}
