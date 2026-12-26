'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Plus, Search, Sparkles } from 'lucide-react';
import { navigation } from '@/config/navigation';
import AccountMenu from './AccountMenu';
import NotificationMenu from './NotificationMenu';
import { useShell } from './ShellContext';
export default function AppHeader({ title, children }: { title?: string; children?: ReactNode }) {
  const pathname = usePathname();
  const { open } = useShell();
  return <>
    <header className="shell-top">
      <span className="shell-title">{navigation.find(item => item.href === pathname)?.label || title}</span>
      <button className="shell-search" onClick={() => open('search')} aria-label="Search records and pages"><Search size={17} /><span>Search records and pages</span><kbd>Ctrl K</kbd></button>
      <div className="shell-actions">
        {pathname !== '/assistant' && <button className="btn btn-sec shell-ask" onClick={() => open('assistant')}><Sparkles size={16} />Ask</button>}
        <button className="btn btn-primary shell-new" onClick={() => open('create')}><Plus size={16} />New</button>
        <NotificationMenu />
        <AccountMenu />
      </div>
    </header>
    {children && <div className="page-context-actions">{children}</div>}
  </>;
}
