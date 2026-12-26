'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, Plus, ReceiptText, Search } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import PageHeader from '@/components/ui/PageHeader';
import Pagination from '@/components/ui/Pagination';
import useToast from '@/components/ui/useToast';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import useRecordShortcut from '@/hooks/useRecordShortcut';
import { downloadCsv } from '@/lib/csv';
import { api, errorText } from '@/lib/http';
import { balanceDue, invoiceState, invoiceStateLabels } from '@/shared/invoices';
import type { Invoice } from '@/shared/invoices';
import { formatMoney, workspaceDate } from '@/shared/workspace';
import { longDate } from './InvoiceDocument';
import InvoiceDetail from './InvoiceDetail';
import InvoiceEditor from './InvoiceEditor';
import { stateTone } from './invoice.utils';
const views = { ALL: 'All', UNPAID: 'Unpaid', OVERDUE: 'Overdue', PAID: 'Paid', DRAFT: 'Drafts', QUOTES: 'Quotes' } as const;
type View = keyof typeof views;
const PAGE = 12;
export default function InvoicesPage() {
  const [rows, setRows] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState(false);
  const { show, toast } = useToast();
  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await api<Invoice[]>('/api/invoices'));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const wanted = new URL(window.location.href).searchParams.get('view');
    if (wanted && wanted in views) setView(wanted as View);
  }, [load]);
  const open = useCallback(async (invoice: { id: number }) => {
    try {
      setSelected(await api<Invoice>(`/api/invoices/${invoice.id}`));
      setEditing(false);
    } catch (failure) {
      show(errorText(failure));
    }
  }, [show]);
  const create = useCallback((value: boolean) => {
    if (!value) return;
    setSelected(null);
    setEditing(true);
  }, []);
  useRecordShortcut(rows, open);
  useCreateShortcut(create);
  const today = workspaceDate();
  const listed = useMemo(() => rows.map(row => ({ ...row, state: invoiceState(row, today) })), [rows, today]);
  const unpaid = (row: { kind: string; state: string }) => row.kind === 'INVOICE' && ['SENT', 'PARTIAL', 'OVERDUE'].includes(row.state);
  const filtered = listed.filter(row => (view === 'ALL' || (view === 'UNPAID' ? unpaid(row) : view === 'QUOTES' ? row.kind === 'QUOTE' : row.kind === 'INVOICE' && row.state === view)) && `${row.number} ${row.customer_name}`.toLowerCase().includes(query.trim().toLowerCase()));
  const sum = (items: Invoice[], value: (row: Invoice) => number) => formatMoney(items.reduce((total, row) => total + value(row), 0));
  const month = listed.filter(row => row.kind === 'INVOICE' && !['DRAFT', 'VOID'].includes(row.state) && row.issue_date.startsWith(today.slice(0, 7)));
  const metrics = [
    { label: 'Owed to you', value: sum(listed.filter(unpaid), balanceDue), detail: `${listed.filter(unpaid).length} unpaid invoices`, view: 'UNPAID' },
    { label: 'Overdue', value: sum(listed.filter(row => row.state === 'OVERDUE'), balanceDue), detail: `${listed.filter(row => row.state === 'OVERDUE').length} past the due date`, view: 'OVERDUE' },
    { label: 'Invoiced this month', value: sum(month, row => row.total), detail: `${month.length} issued`, view: 'ALL' },
    { label: 'Open quotes', value: sum(listed.filter(row => row.kind === 'QUOTE' && row.state === 'SENT'), row => row.total), detail: 'Waiting for an answer', view: 'QUOTES' }
  ] as const;
  const choose = (next: View) => {
    setView(next);
    setPage(1);
  };
  if (editing) return <><AppHeader /><div className="scroll"><InvoiceEditor invoice={selected} onCancel={() => setEditing(false)} onSaved={invoice => {
        setEditing(false);
        setSelected(invoice);
        show(`${invoice.number} saved.`);
        void load();
      }} /></div>{toast}</>;
  if (selected) return <><AppHeader /><div className="scroll"><InvoiceDetail key={selected.id} invoice={selected} notify={show} onBack={() => setSelected(null)} onEdit={() => setEditing(true)} onChange={invoice => {
        setSelected(invoice);
        void load();
      }} /></div>{toast}</>;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE)));
  const exportRows = () => downloadCsv(filtered.map(row => ({ ...row, balance: balanceDue(row), state: invoiceStateLabels[row.state] })), [['number', 'Number'], ['customer_name', 'Customer'], ['issue_date', 'Issued'], ['due_date', 'Due'], ['total', 'Total'], ['amount_paid', 'Paid'], ['balance', 'Balance'], ['state', 'Status']].map(([key, label]) => ({ key: key!, label: label! })), 'invoices.csv');
  return <><AppHeader /><div className="scroll">
    <PageHeader title="Invoices" description="Bill customers and follow every payment."><button className="btn btn-sec" disabled={!filtered.length} onClick={exportRows}><ArrowDownToLine size={16} />Export</button><button className="btn btn-primary" onClick={() => create(true)}><Plus size={16} />New invoice</button></PageHeader>
    {error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}
    <div className="overview-kpis">{metrics.map(metric => <button key={metric.label} className="metric-card" onClick={() => choose(metric.view)}><span className="metric-top">{metric.label}</span><span className="metric-value">{loading ? '—' : metric.value}</span><span className="metric-bottom">{metric.detail}</span></button>)}</div>
    <section className="overview-panel"><div className="record-toolbar"><div className="filter-tabs" role="group" aria-label="Filter documents">{(Object.keys(views) as View[]).map(key => <button key={key} className={view === key ? 'active' : ''} aria-pressed={view === key} onClick={() => choose(key)}>{views[key]}</button>)}</div><label className="filter-search"><Search size={16} /><input aria-label="Search invoices" placeholder="Number or customer" value={query} onChange={event => {
              setQuery(event.target.value);
              setPage(1);
            }} /></label></div>
      {loading ? <div className="empty-state">Loading invoices…</div> : filtered.length ? <div className="table-scroll"><table className="record-table"><thead><tr><th>Document</th><th>Issued</th><th>Due</th><th className="number">Total</th><th className="number">Balance</th><th>Status</th></tr></thead><tbody>{filtered.slice((safePage - 1) * PAGE, safePage * PAGE).map(row => <tr key={row.id}><td><button className="record-open" onClick={() => open(row)}><span className="entity-icon"><ReceiptText size={16} /></span><span><strong>{row.customer_name}</strong><small>{row.number}</small></span></button></td><td data-label="Issued">{longDate(row.issue_date)}</td><td data-label="Due">{longDate(row.due_date)}</td><td data-label="Total" className="number">{formatMoney(row.total)}</td><td data-label="Balance" className="number">{row.kind === 'QUOTE' || row.state === 'VOID' ? '—' : formatMoney(balanceDue(row))}</td><td data-label="Status"><span className={`status-pill ${stateTone(row.state)}`}>{invoiceStateLabels[row.state]}</span></td></tr>)}</tbody></table></div> : <div className="empty-state"><ReceiptText size={30} /><strong>{rows.length ? 'Nothing matches' : 'No invoices yet'}</strong><p>{rows.length ? 'Choose another filter or clear the search.' : 'Create an invoice or a quote, then print it or save it as a PDF for your customer.'}</p>{rows.length ? <button className="btn-text" onClick={() => {
            setQuery('');
            choose('ALL');
          }}>Show all</button> : <button className="btn btn-primary" onClick={() => create(true)}><Plus size={16} />New invoice</button>}</div>}
    </section>
    <Pagination currentPage={safePage} totalItems={filtered.length} itemsPerPage={PAGE} onPageChange={setPage} />
  </div>{toast}</>;
}
