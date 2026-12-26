'use client';

import { useMemo, useState } from 'react';
import { ArrowDownToLine, CalendarDays, ChevronRight, FileText, KeyRound, Search, Wallet } from 'lucide-react';
import Pagination from '@/components/ui/Pagination';
import SavedViews from '@/components/data/SavedViews';
import { downloadCsv } from '@/lib/csv';
import { formatMoney, withWorkspaceOffset, workspaceDate, workspaceInstant, workspaceTimeZone } from '@/shared/workspace';
type BusinessRecord = {
  id: number | string;
  [key: string]: any;
};
type Kind = 'accounts' | 'tenders' | 'meetings' | 'credentials';
const money = (amount: number) => formatMoney(amount, 0);
const date = (value: string) => value ? new Date(value.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
}) : '—';
const settings = {
  accounts: {
    icon: Wallet,
    name: 'Expense',
    fields: ['expense_head', 'company_name', 'description', 'payment_method'],
    columns: ['Expense', 'Business', 'Date', 'Payment method', 'Amount'],
    filters: ['All', 'Trade', 'Digital'],
    filterKey: 'company_name'
  },
  tenders: {
    icon: FileText,
    name: 'Tender',
    fields: ['title', 'organization', 'status', 'tender_type'],
    columns: ['Tender / opportunity', 'Organization', 'Deadline', 'Value', 'Status'],
    filters: ['All', 'UPCOMING', 'IN_PROGRESS', 'SUBMITTED', 'WON', 'LOST'],
    filterKey: 'status'
  },
  meetings: {
    icon: CalendarDays,
    name: 'Meeting',
    fields: ['title', 'contact_name'],
    columns: ['Meeting', 'Contact', 'Date', 'Time', 'Schedule'],
    filters: ['All', 'Upcoming', 'Past'],
    filterKey: ''
  },
  credentials: {
    icon: KeyRound,
    name: 'Credential',
    fields: ['name', 'username', 'url'],
    columns: ['Credential', 'Username', 'Website', 'Expiry date', 'Renewal'],
    filters: ['All', 'Valid', 'Expiring', 'Expired'],
    filterKey: ''
  }
};
const label = (status: string) => status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
export default function BusinessRecordsTable({
  kind,
  records,
  onOpen
}: {
  kind: Kind;
  records: BusinessRecord[];
  onOpen: (record: any) => void;
}) {
  const config = settings[kind];
  const Icon = config.icon;
  const filters = kind === 'accounts' ? ['All', ...Array.from(new Set(records.map(record => String(record.company_name || '').trim()).filter(Boolean))).sort()] : config.filters;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const meetingDate = (value: string) => new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value.replace(' ', 'T') + 'Z');
  const renewal = (record: BusinessRecord) => {
    if (!record.expiry_date) return 'No expiry';
    const days = (new Date(withWorkspaceOffset(record.expiry_date + 'T23:59:59')).getTime() - Date.now()) / 86400000;
    return days < 0 ? 'Expired' : days <= 30 ? 'Expiring' : 'Valid';
  };
  const filtered = useMemo(() => {
    const matches = records.filter(record => {
      const matchesQuery = config.fields.some(field => String(record[field] ?? '').toLowerCase().includes(query.toLowerCase()));
      const status = kind === 'meetings' ? meetingDate(record.scheduled_at).getTime() >= Date.now() ? 'Upcoming' : 'Past' : kind === 'credentials' ? renewal(record) : record[config.filterKey];
      return matchesQuery && (filter === 'All' || filter === status);
    });
    return matches.sort((a, b) => {
      if (sort === 'name') return String(a.title || a.name || a.expense_head || '').localeCompare(String(b.title || b.name || b.expense_head || ''));
      if (sort === 'amount') return Number(b.amount || b.estimated_value || 0) - Number(a.amount || a.estimated_value || 0);
      if (sort === 'date') return String(a.submission_deadline || a.scheduled_at || a.expiry_date || a.expense_date || '9999').localeCompare(String(b.submission_deadline || b.scheduled_at || b.expiry_date || b.expense_date || '9999'));
      return (kind === 'accounts' ? String(b.expense_date).localeCompare(String(a.expense_date)) : 0) || Number(b.id) - Number(a.id);
    });
  }, [records, query, filter, config, kind, sort]);
  const exportCsv = () => {
    const keys = {
      accounts: ['expense_head', 'company_name', 'expense_date', 'payment_method', 'amount'],
      tenders: ['title', 'organization', 'submission_deadline', 'estimated_value', 'status'],
      meetings: ['title', 'contact_name', 'scheduled_at', 'display_time', 'display_schedule'],
      credentials: ['name', 'username', 'url', 'expiry_date', 'display_renewal']
    }[kind];
    const rows = filtered.map(row => ({
      ...row,
      display_time: row.scheduled_at ? meetingDate(row.scheduled_at).toLocaleTimeString('en-GB', {
        timeZone: workspaceTimeZone()
      }) : '',
      display_schedule: row.scheduled_at ? meetingDate(row.scheduled_at).getTime() >= Date.now() ? 'Upcoming' : 'Past' : '',
      display_renewal: kind === 'credentials' ? renewal(row) : ''
    }));
    downloadCsv(rows, keys.map((key, index) => ({
      key,
      label: config.columns[index] || key
    })), kind + '.csv');
  };
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)));
  const stats = kind === 'accounts' ? [['Expenses', records.length], ['Total spending', money(records.reduce((sum, record) => sum + Number(record.amount || 0), 0))], ['Average expense', money(records.length ? records.reduce((sum, record) => sum + Number(record.amount || 0), 0) / records.length : 0)], ['Categories', new Set(records.map(record => record.expense_head).filter(Boolean)).size]] : kind === 'tenders' ? [['Total tenders', records.length], ['Open opportunities', records.filter(record => ['UPCOMING', 'IN_PROGRESS'].includes(record.status)).length], ['Submitted', records.filter(record => record.status === 'SUBMITTED').length], ['Won', records.filter(record => record.status === 'WON').length]] : kind === 'meetings' ? [['Total meetings', records.length], ['Upcoming', records.filter(record => meetingDate(record.scheduled_at) >= new Date()).length], ['Past meetings', records.filter(record => meetingDate(record.scheduled_at) < new Date()).length], ['Contacts', new Set(records.map(record => record.contact_name).filter(Boolean)).size]] : [['Stored credentials', records.length], ['Valid', records.filter(record => renewal(record) === 'Valid').length], ['Expiring in 30 days', records.filter(record => renewal(record) === 'Expiring').length], ['Expired', records.filter(record => renewal(record) === 'Expired').length]];
  return <><div className="overview-kpis">{stats.map(([title, value]) => <div className="metric-card" key={String(title)}><div className="metric-top">{title}<span className="metric-icon"><Icon size={15} /></span></div><div className="metric-value">{value}</div></div>)}</div><section className="overview-panel"><div className="list-view-controls"><SavedViews scope={kind} current={{
          query,
          filter,
          sort
        }} onApply={view => {
          setQuery(view.query);
          setFilter(filters.includes(view.filter) ? view.filter : 'All');
          setSort(view.sort);
          setPage(1);
        }} /><div className="list-view-actions"><select className="list-select" aria-label="Sort records" value={sort} onChange={event => {
            setSort(event.target.value);
            setPage(1);
          }}><option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="date">Date (soonest)</option>{(kind === 'accounts' || kind === 'tenders') && <option value="amount">Largest amount</option>}</select><button className="btn btn-sec" disabled={!filtered.length} onClick={exportCsv}><ArrowDownToLine size={15} />Export</button></div></div><div className="record-toolbar"><div className="filter-tabs">{filters.map(item => <button key={item} className={filter === item ? 'active' : ''} aria-pressed={filter === item} onClick={() => {
            setFilter(item);
            setPage(1);
          }}>{label(item)}</button>)}</div><label className="filter-search"><Search size={14} /><input aria-label={`Search ${kind}`} placeholder={`Search ${kind === 'accounts' ? 'expenses' : kind}…`} value={query} onChange={event => {
            setQuery(event.target.value);
            setPage(1);
          }} /></label></div>{filtered.length ? <div className="table-scroll"><table className="record-table"><thead><tr>{config.columns.map(column => <th key={column}>{column}</th>)}<th><span className="sr-only">Open details</span></th></tr></thead><tbody>{filtered.slice((safePage - 1) * 10, safePage * 10).map(record => {
              const first = kind === 'accounts' ? record.expense_head || record.description || 'Business expense' : kind === 'credentials' ? record.name : record.title;
              const values = kind === 'accounts' ? [record.company_name || '—', date(record.expense_date), record.payment_method || '—', money(Number(record.amount || 0))] : kind === 'tenders' ? [record.organization || '—', record.submission_deadline ? date(workspaceDate(workspaceInstant(record.submission_deadline))) : '—', money(Number(record.estimated_value || 0)), <span key="status" className={`status-pill ${record.status === 'WON' ? 'positive' : record.status === 'LOST' ? 'negative' : 'neutral'}`}>{label(record.status || 'UPCOMING')}</span>] : kind === 'meetings' ? [record.contact_name || '—', meetingDate(record.scheduled_at).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: workspaceTimeZone()
              }), meetingDate(record.scheduled_at).toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                timeZone: workspaceTimeZone()
              }), <span key="status" className={`status-pill ${meetingDate(record.scheduled_at) >= new Date() ? 'positive' : ''}`}>{meetingDate(record.scheduled_at) >= new Date() ? 'Upcoming' : 'Past'}</span>] : [record.username || '—', record.url ? String(record.url).replace(/^https?:\/\//, '').split('/')[0] : '—', date(record.expiry_date), <span key="status" className={`status-pill ${renewal(record) === 'Expired' ? 'negative' : renewal(record) === 'Expiring' ? 'warning' : 'positive'}`}>{renewal(record)}</span>];
              return <tr key={record.id}><td><button className="record-open" onClick={() => onOpen(record)}><span className="entity-icon"><Icon size={15} /></span><span><strong>{first}</strong><small>{kind === 'accounts' ? record.description || `EXP-${record.id}` : kind === 'credentials' ? `KEY-${record.id}` : kind === 'meetings' ? `MTG-${record.id}` : record.tender_type === 'GOVT' ? 'Government tender' : 'Private tender'}</small></span></button></td>{values.map((value, index) => <td key={index} data-label={config.columns[index + 1]}>{value}</td>)}<td><button className="btn-text" onClick={() => onOpen(record)} aria-label={`View ${first}`}>View<ChevronRight size={16} /></button></td></tr>;
            })}</tbody></table></div> : <div className="empty-state"><Search size={28} /><strong>No matching records</strong><p>Try another search term or clear the filters.</p><button className="btn-text" onClick={() => {
          setQuery('');
          setFilter('All');
        }}>Clear filters</button></div>}<div className="table-footer"><span>{filtered.length} {filtered.length === 1 ? 'record' : 'records'}{filter !== 'All' || query ? ` of ${records.length}` : ''}</span></div></section><Pagination currentPage={safePage} totalItems={filtered.length} itemsPerPage={10} onPageChange={setPage} /></>;
}
