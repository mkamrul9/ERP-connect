'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { navigation, navigationGroups } from '@/config/navigation';
import BrandMark from './BrandMark';
import { useShell } from './ShellContext';
export default function AppSidebar() {
  const pathname = usePathname();
  const { user, workspace } = useAuth();
  const { panel, open } = useShell();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem('erp-sidebar') === 'collapsed'), []);
  const toggle = () => {
    localStorage.setItem('erp-sidebar', collapsed ? 'expanded' : 'collapsed');
    setCollapsed(!collapsed);
  };
  const items = navigation.filter(item => !item.admin || user?.role === 'Admin');
  return <>
    {panel === 'menu' && <div className="shell-scrim" onClick={() => open(null)} />}
    <aside className={`shell-nav${collapsed ? ' is-collapsed' : ''}${panel === 'menu' ? ' is-open' : ''}`} aria-label="Main navigation">
      <div className="shell-brand"><Link href="/" aria-label="Go to overview"><BrandMark /><span><strong>{workspace.company_name}</strong><small>ERP-connect</small></span></Link><button className="shell-close" onClick={() => open(null)} aria-label="Close navigation"><X size={20} /></button></div>
      <nav className="shell-links">{navigationGroups.map(group => {
        const links = items.filter(item => item.group === group);
        return links.length > 0 && <div key={group} role="group" aria-label={group}><p>{group}</p>{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} title={collapsed ? label : undefined} aria-current={pathname === href ? 'page' : undefined} onClick={() => open(null)}><Icon size={18} /><span>{label}</span></Link>)}</div>;
      })}</nav>
      <button className="shell-collapse" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Collapse</span></button>
    </aside>
  </>;
}
