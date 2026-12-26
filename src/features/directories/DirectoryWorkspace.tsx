'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowDownToLine, Building2, CheckCheck, ChevronLeft, ChevronRight, CircleDollarSign, Package, Pencil, Plus, Search, Users } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import PageHeader from '@/components/ui/PageHeader';
import Dialog from '@/components/ui/Dialog';
import useRecordShortcut from '@/hooks/useRecordShortcut';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import { directoryDefinitions } from './directory.config';
import type { DirectoryRecord } from './directory.types';
import SavedViews from '@/components/data/SavedViews';
import { downloadCsv } from '@/lib/csv';
import { formatMoney, workspaceCurrency } from '@/shared/workspace';
const statusClass = (status: string) => ['Active', 'In use'].includes(status) ? 'positive' : ['Negotiation', 'In repair'].includes(status) ? 'warning' : ['Lost', 'Retired'].includes(status) ? 'negative' : 'neutral';
export default function DirectoryWorkspace({
  kind
}: {
  kind: 'customers' | 'assets';
}) {
  const config = directoryDefinitions[kind];
  const Icon = config.icon;
  const [records, setRecords] = useState<DirectoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<DirectoryRecord | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archive, setArchive] = useState<DirectoryRecord | null>(null);
  const [undo, setUndo] = useState<DirectoryRecord | null>(null);
  const [toast, setToast] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/${kind}`);
      if (!response.ok) throw new Error('Unable to load records. Please try again.');
      setRecords(await response.json());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to connect.');
    } finally {
      setLoading(false);
    }
  }, [kind]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    setPage(1);
  }, [query, filter]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const filtered = useMemo(() => records.filter(record => (filter === 'All' || record.status === filter) && config.fields.some(field => String(record[field.key] ?? '').toLowerCase().includes(query.trim().toLowerCase()))).sort((a, b) => sort === 'name' ? String(a.company || a.item).localeCompare(String(b.company || b.item)) : sort === 'value' ? Number(b.value || 0) - Number(a.value || 0) : Number(b.id) - Number(a.id)), [records, filter, query, config, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const activePage = Math.min(page, pages);
  const visible = filtered.slice((activePage - 1) * 10, activePage * 10);
  const open = (record: DirectoryRecord | 'new') => {
    setForm(Object.fromEntries(config.fields.map(field => [field.key, record === 'new' ? field.options?.[0] || '' : String(record[field.key] ?? '')])));
    setFormError('');
    setEditing(record);
  };
  useRecordShortcut(records, open);
  useCreateShortcut(value => {
    if (value) open('new');
  });
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError('');
    try {
      const response = await fetch(`/api/${kind}${editing === 'new' ? '' : `/${editing.id}`}`, {
        method: editing === 'new' ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(form)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save this record.');
      setEditing(null);
      setToast(`${config.singular === 'customer' ? 'Customer' : 'Asset'} ${editing === 'new' ? 'added' : 'updated'} successfully.`);
      await load();
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : 'Could not save this record.');
    } finally {
      setSaving(false);
    }
  };
  const archiveRecord = async () => {
    if (!archive) return;
    setSaving(true);
    setFormError('');
    try {
      const response = await fetch(`/api/${kind}/${archive.id}`, {
        method: 'DELETE'
      });
      if (!response.ok) throw new Error('Could not archive this record.');
      setUndo(archive);
      setRecords(rows => rows.filter(row => row.id !== archive.id));
      setArchive(null);
      setToast('Record archived. You can undo this action.');
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : 'Could not archive.');
    } finally {
      setSaving(false);
    }
  };
  const restore = async () => {
    if (!undo) return;
    try {
      const response = await fetch(`/api/${kind}/${undo.id}/restore`, {
        method: 'POST'
      });
      if (!response.ok) throw new Error();
      setUndo(null);
      setToast('Record restored.');
      load();
    } catch {
      setToast('Unable to restore. Please try again.');
    }
  };
  const exportCsv = () => downloadCsv(filtered, config.fields.map(field => ({
    key: field.key,
    label: field.label
  })), kind + '.csv');
  const metrics = kind === 'customers' ? [{
    label: 'Total customers',
    value: records.length,
    icon: Users,
    detail: 'Relationships in your workspace'
  }, {
    label: 'Active customers',
    value: records.filter(row => row.status === 'Active').length,
    icon: CheckCheck,
    detail: 'Current business relationships'
  }, {
    label: 'Open opportunities',
    value: records.filter(row => ['Lead', 'Negotiation'].includes(String(row.status))).length,
    icon: Building2,
    detail: 'Leads and ongoing negotiations'
  }, {
    label: 'Pipeline value',
    value: formatMoney(records.filter(row => row.status !== 'Lost').reduce((sum, row) => sum + Number(row.value || 0), 0)),
    icon: CircleDollarSign,
    detail: 'Combined value excluding lost leads'
  }] : [{
    label: 'Total assets',
    value: records.length,
    icon: Package,
    detail: 'Assets in your workspace'
  }, {
    label: 'In use',
    value: records.filter(row => row.status === 'In use').length,
    icon: Users,
    detail: 'Currently deployed to your team'
  }, {
    label: 'Available',
    value: records.filter(row => row.status === 'Available').length,
    icon: CheckCheck,
    detail: 'Ready for assignment'
  }, {
    label: 'In repair',
    value: records.filter(row => row.status === 'In repair').length,
    icon: Package,
    detail: 'Assets needing attention'
  }];
  return <><AppHeader /><div className="scroll"><PageHeader title={config.title} description={config.description}><button className="btn btn-sec" disabled={!filtered.length} onClick={exportCsv}><ArrowDownToLine size={14} />Export</button><button className="btn btn-primary" onClick={() => open('new')}><Plus size={14} />Add {config.singular}</button></PageHeader><div className="overview-kpis">{metrics.map(({
          label,
          value,
          icon: MetricIcon,
          detail
        }) => <div className="metric-card" key={label}><div className="metric-top">{label}<span className="metric-icon"><MetricIcon size={15} /></span></div><div className="metric-value">{loading ? '—' : value}</div><p className="metric-bottom">{detail}</p></div>)}</div>{error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}<section className="overview-panel"><div className="list-view-controls"><SavedViews scope={kind} current={{
            query,
            filter,
            sort
          }} onApply={view => {
            setQuery(view.query);
            setFilter(config.statuses.includes(view.filter) ? view.filter : 'All');
            setSort(view.sort);
            setPage(1);
          }} /><select className="list-select" aria-label="Sort records" value={sort} onChange={event => {
            setSort(event.target.value);
            setPage(1);
          }}><option value="newest">Newest first</option><option value="name">Name A–Z</option>{kind === 'customers' && <option value="value">Highest value</option>}</select></div><div className="record-toolbar"><div className="filter-tabs" aria-label="Filter by status">{['All', ...config.statuses].map(status => <button key={status} className={filter === status ? 'active' : ''} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}{status === 'All' && <span style={{
                marginLeft: 5
              }} className="count-pill">{records.length}</span>}</button>)}</div><label className="filter-search"><Search size={14} /><input aria-label={`Search ${kind}`} placeholder={`Search ${kind}…`} value={query} onChange={event => setQuery(event.target.value)} /></label></div>{loading ? <><div className="loading-line" /><div className="empty-state">Loading {kind}…</div></> : visible.length ? <div className="table-scroll"><table className="record-table"><thead><tr><th>{kind === 'customers' ? 'Company' : 'Asset'}</th>{kind === 'customers' ? <><th>Contact person</th><th>Contact details</th><th>Value</th></> : <><th>Category</th><th>Assigned to</th><th>Condition</th></>}<th>Status</th><th style={{
                  textAlign: 'right'
                }}>Actions</th></tr></thead><tbody>{visible.map(record => <tr key={record.id}><td><div className="table-identity"><span className="entity-icon"><Icon size={16} /></span><div><span className="table-name">{record.company || record.item}</span><span className="table-sub">{kind === 'customers' ? 'CUS' : 'AST'}-{String(record.id).padStart(4, '0')}</span></div></div></td>{kind === 'customers' ? <><td data-label="Contact">{record.contact || <span className="muted">Not added</span>}</td><td data-label="Details">{record.email ? <a href={`mailto:${record.email}`}>{record.email}</a> : <span className="muted">No email</span>}<span className="table-sub">{record.phone}</span></td><td data-label="Value">{formatMoney(Number(record.value || 0))}</td></> : <><td data-label="Category">{record.category}</td><td data-label="Assigned to">{record.assigned_to || <span className="muted">Unassigned</span>}</td><td data-label="Condition">{record.condition}</td></>}<td data-label="Status"><span className={`status-pill ${statusClass(String(record.status))}`}>{record.status}</span></td><td><div className="row-actions"><button className="icon-button" onClick={() => open(record)} aria-label={`Edit ${record.company || record.item}`} title="Edit"><Pencil size={15} /></button><button className="icon-button" onClick={() => {
                      setArchive(record);
                      setFormError('');
                    }} aria-label={`Archive ${record.company || record.item}`} title="Archive"><Archive size={15} /></button></div></td></tr>)}</tbody></table></div> : <div className="empty-state"><Icon size={32} /><strong>{query || filter !== 'All' ? 'No matching records' : `Your ${kind === 'customers' ? 'customer directory' : 'asset register'} starts here`}</strong><p>{query || filter !== 'All' ? 'Try a different search or status filter.' : `Add your first ${config.singular} to keep your business information organized.`}</p>{query || filter !== 'All' ? <button className="btn-text" onClick={() => {
            setQuery('');
            setFilter('All');
          }}>Clear filters</button> : <button className="btn btn-primary" onClick={() => open('new')}><Plus size={14} />Add {config.singular}</button>}</div>}<div className="table-footer"><span>{filtered.length ? `Showing ${(activePage - 1) * 10 + 1}–${Math.min(activePage * 10, filtered.length)} of ${filtered.length}` : '0 records'}</span><div style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center'
          }}><span>Page {activePage} of {pages}</span><button className="icon-button" disabled={activePage === 1} onClick={() => setPage(activePage - 1)} aria-label="Previous page"><ChevronLeft size={14} /></button><button className="icon-button" disabled={activePage === pages} onClick={() => setPage(activePage + 1)} aria-label="Next page"><ChevronRight size={14} /></button></div></div></section></div>
    {editing && <Dialog title={`${editing === 'new' ? 'Add' : 'Edit'} ${config.singular}`} onClose={() => {
      if (!saving) setEditing(null);
    }}><form onSubmit={save}>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="form-grid">{config.fields.map((field, index) => <label key={field.key} className="form-field">{field.label}{field.key === 'value' ? ` (${workspaceCurrency()})` : ''}{field.required ? ' *' : ''}{field.options ? <select value={form[field.key]} onChange={event => setForm({
              ...form,
              [field.key]: event.target.value
            })}>{field.options.map(option => <option key={option}>{option}</option>)}</select> : <input autoFocus={index === 0} type={field.type || 'text'} required={field.required} maxLength={500} min={field.type === 'number' ? 0 : undefined} step={field.type === 'number' ? '0.01' : undefined} placeholder={field.placeholder} value={form[field.key]} onChange={event => setForm({
              ...form,
              [field.key]: event.target.value
            })} />}</label>)}</div><div className="dialog-footer"><button type="button" className="btn btn-sec" disabled={saving} onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : `Save ${config.singular}`}</button></div></form></Dialog>}
    {archive && <Dialog title={`Archive ${config.singular}?`} onClose={() => {
      if (!saving) setArchive(null);
    }}>{formError && <div className="form-error" role="alert">{formError}</div>}<p style={{
        color: 'var(--text-sec)',
        fontSize: 13,
        lineHeight: 1.8
      }}>“{archive.company || archive.item}” will be removed from the active directory. You can undo this action using the message below.</p><div className="dialog-footer"><button className="btn btn-sec" disabled={saving} onClick={() => setArchive(null)}>Keep record</button><button className="btn btn-danger" disabled={saving} onClick={archiveRecord}>{saving ? 'Archiving…' : 'Archive record'}</button></div></Dialog>}
    {toast && <div className="toast-message" role="status">{toast}{undo && <button className="btn-text" onClick={restore} style={{
        marginLeft: 12
      }}>Undo</button>}</div>}
  </>;
}
