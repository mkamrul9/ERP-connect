'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, FileText, Search } from 'lucide-react';
import Dialog from '@/components/ui/Dialog';
import { useAuth } from '@/providers/AuthProvider';
import { navigation } from '@/config/navigation';
import type { SearchResult } from '@/shared/search.types';
export default function WorkspaceSearch({ onClose }: { onClose: () => void }) {
  const {
    user
  } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pages = navigation.filter(page => (!page.admin || user?.role === 'Admin') && `${page.label} ${page.description}`.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => {
    if (query.trim().length < 2) {
      setRecords([]);
      setLoading(false);
      setError('');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal
        });
        if (!response.ok) throw new Error();
        setRecords(await response.json());
        setError('');
      } catch {
        if (!controller.signal.aborted) {
          setRecords([]);
          setError('Record search is unavailable. You can still open a page below.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return <Dialog title="Search" onClose={onClose} className="command-dialog">
      <div className="command-input"><Search size={20} /><input aria-label="Search records and pages" placeholder="Search tasks, customers, or pages" value={query} onChange={event => setQuery(event.target.value)} /></div>
      {loading && <div className="command-label" role="status">Searching records…</div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!!records.length && <><div className="command-label">Records</div><div className="command-results">{records.map(record => <a className="command-result-link" href={record.href} key={record.id}><span className="command-icon"><FileText size={18} /></span><span><strong>{record.title}</strong><small>{record.module}</small></span><ArrowUpRight size={16} /></a>)}</div></>}
      {!!pages.length && <><div className="command-label">Pages</div><div className="command-results">{pages.map(({
            href,
            label,
            icon: Icon
          }) => <button key={href} onClick={() => {
            onClose();
            router.push(href);
          }}><span className="command-icon"><Icon size={18} /></span><span><strong>{label}</strong></span><ArrowUpRight size={16} /></button>)}</div></>}
      {!loading && !records.length && !pages.length && <div className="empty-state"><Search size={28} /><strong>No results</strong><p>Try a different name or a shorter search.</p></div>}
      <div className="command-footer">Search records and pages <span><kbd>Esc</kbd> to close</span></div>
    </Dialog>;
}
