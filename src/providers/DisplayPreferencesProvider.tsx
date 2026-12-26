'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';
type TextSize = 'standard' | 'large';
type RowSpacing = 'comfortable' | 'compact';
type Preferences = {
  textSize: TextSize;
  rowSpacing: RowSpacing;
};
const defaults: Preferences = {
  textSize: 'standard',
  rowSpacing: 'comfortable'
};
const Context = createContext({
  ...defaults,
  update: (_value: Partial<Preferences>) => {}
});
export function DisplayPreferencesProvider({
  children
}: {
  children: ReactNode;
}) {
  const {
    user
  } = useAuth();
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const key = `erp:display:${user?.id || 'guest'}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      setPreferences({
        textSize: saved?.textSize === 'large' ? 'large' : 'standard',
        rowSpacing: saved?.rowSpacing === 'compact' ? 'compact' : 'comfortable'
      });
    } catch {
      setPreferences(defaults);
    }
  }, [key]);
  useEffect(() => {
    document.documentElement.dataset.textSize = preferences.textSize;
    document.documentElement.dataset.rowSpacing = preferences.rowSpacing;
  }, [preferences]);
  const update = (value: Partial<Preferences>) => {
    const next = {
      ...preferences,
      ...value
    };
    setPreferences(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {/* Display changes still work for this session. */}
  };
  return <Context.Provider value={{
    ...preferences,
    update
  }}>{children}</Context.Provider>;
}
export const useDisplayPreferences = () => useContext(Context);
