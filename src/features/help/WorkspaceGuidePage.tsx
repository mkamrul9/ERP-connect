'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BookOpen, CalendarDays, Layers, ListTodo, Receipt, Search, Smartphone, Sparkles, UserPlus, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import PageHeader from '@/components/ui/PageHeader';
import { useAuth } from '@/providers/AuthProvider';
import { navigation } from '@/config/navigation';
export default function WorkspaceGuidePage() {
  const {
    user
  } = useAuth();
  const [query, setQuery] = useState('');
  const results = useMemo(() => navigation.filter(item => item.href !== '/chat' && (!item.admin || user?.role === 'Admin') && `${item.label} ${item.description}`.toLowerCase().includes(query.toLowerCase())), [user, query]);
  const guides: { title: string; description: string; href?: string; icon: LucideIcon }[] = [{
    title: 'Plan your day',
    description: 'Open Tasks, choose a date, and review your assignments. Open a task to update its status or view the details.',
    href: '/dashboard',
    icon: ListTodo
  }, {
    title: 'Manage attendance & leave',
    description: 'Check in from Overview or People & attendance. Use the leave tab to submit or review time-off requests.',
    href: '/hr',
    icon: CalendarDays
  }, {
    title: 'Ask the assistant',
    description: 'Ask what is due or say “add a task for Friday”. It shows you a card first and saves only when you confirm.',
    href: '/assistant',
    icon: Sparkles
  }, {
    title: 'Put it on your phone',
    description: 'Open this address in your phone’s browser, then choose “Install app” (Android) or Share → “Add to Home Screen” (iPhone).',
    icon: Smartphone
  }, ...(user?.role === 'Admin' ? [{
    title: 'Send an invoice',
    description: 'Create an invoice or quote, print it or save it as a PDF, and record payments as they arrive.',
    href: '/invoices',
    icon: Receipt
  }, {
    title: 'Keep spending organized',
    description: 'Open Expenses and choose a month. Add an expense with a category and payment method, or open Spending insights.',
    href: '/accounts',
    icon: Wallet
  }, {
    title: 'Add your team',
    description: 'Open Settings → Team. New members choose their own password the first time they sign in.',
    href: '/admin?tab=team',
    icon: UserPlus
  }] : [])];
  return <><AppHeader /><div className="scroll"><PageHeader title="Help" description="Find a feature or learn a task." /><section className="guide-hero"><span className="brand-mark"><BookOpen size={23} /></span><h2>Find a feature</h2><p>Search by what you want to do.</p><label className="filter-search"><Search size={17} /><input aria-label="Find a workspace feature" placeholder="Try tasks, expenses, attendance…" value={query} onChange={event => setQuery(event.target.value)} /></label></section><div className="guide-layout"><section className="overview-panel"><div className="panel-heading"><h2><Layers size={16} />Explore the workspace</h2><span className="count-pill">{results.length} pages</span></div><div className="command-results" style={{
            maxHeight: 'none',
            paddingTop: 12
          }}>{results.map(({
              href,
              label,
              description,
              icon: Icon
            }) => <Link key={href} className="guide-link" href={href}><span className="entity-icon"><Icon size={16} /></span><span><strong>{label}</strong><small>{description}</small></span><ArrowUpRight size={14} /></Link>)}{!results.length && <div className="empty-state"><Search size={28} /><strong>No matching features</strong><p>Try a shorter or different search term.</p><button className="btn-text" onClick={() => setQuery('')}>Clear search</button></div>}</div></section><aside className="guide-cards">{guides.map(({
            title,
            description,
            href,
            icon: Icon
          }) => <article key={title} className="overview-panel guide-card"><span className="entity-icon"><Icon size={18} /></span><h3>{title}</h3><p>{description}</p>{href && <Link className="btn-text" href={href}>Open <ArrowUpRight size={13} /></Link>}</article>)}</aside></div></div></>;
}
