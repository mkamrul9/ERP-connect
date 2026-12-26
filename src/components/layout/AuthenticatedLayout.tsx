'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { WifiOff } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { isAdminRoute } from '@/config/navigation';
import AssistantChat from '@/features/assistant/AssistantChat';
import Dialog from '@/components/ui/Dialog';
import AppSidebar from './AppSidebar';
import BrandMark from './BrandMark';
import MobileTabs from './MobileTabs';
import PasswordDialog from './PasswordDialog';
import QuickCreate from './QuickCreate';
import { ShellProvider, useShell } from './ShellContext';
import WorkspaceSearch from './WorkspaceSearch';
const PUBLIC_PAGES = ['/login', '/offline'];
function Overlays() {
  const { panel, open } = useShell();
  const { mustChangePassword } = useAuth();
  const close = () => open(null);
  if (mustChangePassword) return <PasswordDialog required onClose={close} />;
  if (panel === 'search') return <WorkspaceSearch onClose={close} />;
  if (panel === 'create') return <QuickCreate onClose={close} />;
  if (panel === 'password') return <PasswordDialog onClose={close} />;
  if (panel === 'assistant') return <Dialog title="Assistant" className="assistant-sheet" onClose={close}><AssistantChat onNavigate={close} /></Dialog>;
  return null;
}
function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    addEventListener('online', update);
    addEventListener('offline', update);
    return () => {
      removeEventListener('online', update);
      removeEventListener('offline', update);
    };
  }, []);
  return offline;
}
export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const offline = useOffline();
  const isPublic = PUBLIC_PAGES.includes(pathname);
  const forbidden = Boolean(user && user.role !== 'Admin' && isAdminRoute(pathname));
  useEffect(() => {
    const originalFetch = window.fetch;
    // An expired session can surface on any request, so it is handled once here.
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      const url = String(args[0] instanceof Request ? args[0].url : args[0]);
      if (response.status === 401 && url.startsWith('/api/') && !url.startsWith('/api/auth/login') && !PUBLIC_PAGES.includes(window.location.pathname)) {
        localStorage.removeItem('erp:session');
        window.location.href = '/login';
      }
      return response;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);
  useEffect(() => {
    if (loading || isPublic) return;
    if (!user) router.replace('/login');else if (forbidden) router.replace('/');
  }, [loading, isPublic, user, forbidden, router]);
  if (isPublic) return <>{children}</>;
  if (loading || !user || forbidden) return <div className="shell-loading" role="status"><BrandMark size={44} /><span>Opening your workspace…</span></div>;
  return <ShellProvider><div className="shell">
    <AppSidebar />
    <main className="shell-main" id="main-content">{offline && <div className="shell-offline" role="status"><WifiOff size={16} />You’re offline. Changes can’t be saved until you reconnect.</div>}{children}</main>
    <MobileTabs />
    <Overlays />
  </div></ShellProvider>;
}
