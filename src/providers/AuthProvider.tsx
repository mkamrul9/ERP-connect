'use client';

import type { ReactNode } from 'react';
import { createContext, Fragment, useCallback, useContext, useEffect, useState } from 'react';
import { setWorkspaceLocale, workspaceDefaults } from '@/shared/workspace';
import type { WorkspaceProfile } from '@/shared/workspace';
export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  avatar_color?: string;
}
interface Session {
  user: User;
  workspace: WorkspaceProfile;
  must_change_password?: boolean;
}
interface AuthContextType {
  user: User | null;
  workspace: WorkspaceProfile;
  mustChangePassword: boolean;
  loading: boolean;
  refresh: () => Promise<boolean>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthContextType>({ user: null, workspace: workspaceDefaults, mustChangePassword: false, loading: true, refresh: async () => false, logout: async () => {} });
const CACHE = 'erp:session';

/** The session itself is an HttpOnly cookie; only the display profile is kept here so the app opens instantly. */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const apply = useCallback((next: Session | null) => {
    if (next) {
      setWorkspaceLocale(next.workspace);
      localStorage.setItem(CACHE, JSON.stringify(next));
    } else localStorage.removeItem(CACHE);
    setSession(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
  }, []);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        apply(await response.json());
        return true;
      }
      if (response.status === 401) apply(null);
    } catch {/* Offline: keep showing the last known profile. */}
    return false;
  }, [apply]);
  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (cached?.user && cached.workspace) {
        setWorkspaceLocale(cached.workspace);
        setSession(cached);
        setLoading(false);
      }
    } catch {
      localStorage.removeItem(CACHE);
    }
    void refresh().finally(() => setLoading(false));
  }, [refresh]);
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem(CACHE);
    sessionStorage.clear();
    window.location.href = '/login';
  };
  const workspace = session?.workspace || workspaceDefaults;
  // Money, dates, and weekends are formatted while rendering, so a changed locale redraws the pages.
  return <AuthContext.Provider value={{ user: session?.user || null, workspace, mustChangePassword: Boolean(session?.must_change_password), loading, refresh, logout }}>
      <Fragment key={`${workspace.currency}|${workspace.timezone}|${workspace.weekend_days}`}>{children}</Fragment>
    </AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
