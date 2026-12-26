'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, ListTodo, Menu, Plus, Sparkles } from 'lucide-react';
import { useShell } from './ShellContext';
export default function MobileTabs() {
  const pathname = usePathname();
  const { panel, open } = useShell();
  const tab = (href: string, label: string, Icon: typeof Home) => <Link href={href} aria-current={pathname === href ? 'page' : undefined}><Icon size={22} /><span>{label}</span></Link>;
  return <nav className="shell-tabs" aria-label="Quick navigation">
    {tab('/', 'Home', Home)}
    {tab('/dashboard', 'Tasks', ListTodo)}
    <button className="shell-tab-new" onClick={() => open('create')} aria-label="Create new"><Plus size={24} /></button>
    {tab('/assistant', 'Assistant', Sparkles)}
    <button onClick={() => open('menu')} aria-expanded={panel === 'menu'}><Menu size={22} /><span>Menu</span></button>
  </nav>;
}
