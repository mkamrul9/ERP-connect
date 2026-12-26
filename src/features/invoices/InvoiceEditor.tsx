'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { invoiceTotals } from '@/shared/invoices';
import type { Invoice, InvoiceKind } from '@/shared/invoices';
import { formatMoney, workspaceCurrency, workspaceDate } from '@/shared/workspace';
interface Customer {
  id: number;
  company: string;
  email: string;
}
type Line = { description: string; quantity: string; unit_price: string };
const blankLine = (): Line => ({ description: '', quantity: '1', unit_price: '' });
export default function InvoiceEditor({ invoice, onSaved, onCancel }: { invoice: Invoice | null; onSaved: (invoice: Invoice) => void; onCancel: () => void }) {
  const { workspace } = useAuth();
  const [kind, setKind] = useState<InvoiceKind>(invoice?.kind || 'INVOICE');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [form, setForm] = useState({
    customer_name: invoice?.customer_name || '',
    customer_email: invoice?.customer_email || '',
    customer_address: invoice?.customer_address || '',
    issue_date: invoice?.issue_date || workspaceDate(),
    due_date: invoice ? invoice.due_date || '' : workspaceDate(new Date(Date.now() + 30 * 86400000)),
    discount: String(invoice?.discount || ''),
    tax_rate: String(invoice ? invoice.tax_rate : Number(workspace.default_tax_rate) || ''),
    notes: invoice?.notes || ''
  });
  const [lines, setLines] = useState<Line[]>(invoice?.items.map(item => ({ description: item.description, quantity: String(item.quantity), unit_price: String(item.unit_price) })) || [blankLine()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Customer[]>('/api/customers').then(setCustomers).catch(() => {/* A customer can still be typed in. */});
  }, []);
  const change = (key: keyof typeof form, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const editLine = (index: number, key: keyof Line, value: string) => setLines(previous => previous.map((line, position) => position === index ? { ...line, [key]: value } : line));
  const chooseCustomer = (name: string) => {
    const match = customers.find(customer => customer.company === name);
    setForm(previous => ({ ...previous, customer_name: name, ...(match?.email ? { customer_email: match.email } : {}) }));
  };
  const items = lines.map(line => ({ description: line.description, quantity: Number(line.quantity) || 0, unit_price: Number(line.unit_price) || 0 }));
  const totals = invoiceTotals(items, Number(form.discount) || 0, Number(form.tax_rate) || 0);
  const save = async (status: 'DRAFT' | 'SENT') => {
    setBusy(true);
    setError('');
    try {
      const body = { ...form, kind, status, items, customer_id: customers.find(customer => customer.company === form.customer_name)?.id ?? null };
      onSaved(await api<Invoice>(invoice ? `/api/invoices/${invoice.id}` : '/api/invoices', invoice ? 'PATCH' : 'POST', body));
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value === 'SENT' ? 'SENT' : 'DRAFT');
  };
  const noun = kind === 'QUOTE' ? 'quote' : 'invoice';
  return <form className="invoice-editor" onSubmit={submit}>
    <div className="page-intro"><div><h1>{invoice ? `Edit ${invoice.number}` : `New ${noun}`}</h1></div>{!invoice && <div className="segmented" role="group" aria-label="Document type">{(['INVOICE', 'QUOTE'] as const).map(value => <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(value)}>{value === 'QUOTE' ? 'Quote' : 'Invoice'}</button>)}</div>}</div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <section className="overview-panel form-panel"><div className="form-grid">
      <label className="form-field">Customer *<input list="invoice-customers" required maxLength={200} placeholder="Choose or type a name" value={form.customer_name} onChange={event => chooseCustomer(event.target.value)} /><datalist id="invoice-customers">{customers.map(customer => <option key={customer.id} value={customer.company} />)}</datalist></label>
      <label className="form-field">Customer email<input type="email" value={form.customer_email} onChange={event => change('customer_email', event.target.value)} /></label>
      <label className="form-field full">Billing address<textarea rows={2} maxLength={500} value={form.customer_address} onChange={event => change('customer_address', event.target.value)} /></label>
      <label className="form-field">Issue date *<input type="date" required value={form.issue_date} onChange={event => change('issue_date', event.target.value)} /></label>
      <label className="form-field">{kind === 'QUOTE' ? 'Valid until' : 'Due date'}<input type="date" min={form.issue_date} value={form.due_date} onChange={event => change('due_date', event.target.value)} /></label>
    </div></section>
    <section className="overview-panel form-panel"><h2>Items</h2><div className="line-items"><div className="line-head" aria-hidden="true"><span>Description</span><span>Quantity</span><span>Price ({workspaceCurrency()})</span><span>Amount</span><span /></div>
      {lines.map((line, index) => <div className="line-item" key={index}><input aria-label={`Item ${index + 1} description`} required maxLength={500} placeholder="What are you charging for?" value={line.description} onChange={event => editLine(index, 'description', event.target.value)} /><input aria-label={`Item ${index + 1} quantity`} type="number" inputMode="decimal" min="0.01" step="any" required value={line.quantity} onChange={event => editLine(index, 'quantity', event.target.value)} /><input aria-label={`Item ${index + 1} price`} type="number" inputMode="decimal" min="0" step="any" required placeholder="0" value={line.unit_price} onChange={event => editLine(index, 'unit_price', event.target.value)} /><span className="line-amount">{formatMoney(invoiceTotals([items[index]!], 0, 0).total)}</span><button type="button" className="icon-button" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_line, position) => position !== index))} aria-label={`Remove item ${index + 1}`}><Trash2 size={16} /></button></div>)}
      <button type="button" className="btn-text" onClick={() => setLines([...lines, blankLine()])}><Plus size={15} />Add item</button></div>
      <div className="invoice-summary"><label className="form-field">Notes<textarea rows={4} maxLength={2000} placeholder="Payment details or a short message" value={form.notes} onChange={event => change('notes', event.target.value)} /></label><dl className="totals"><div><dt>Subtotal</dt><dd>{formatMoney(totals.subtotal)}</dd></div><div><dt><label htmlFor="invoice-discount">Discount</label></dt><dd><input id="invoice-discount" type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={form.discount} onChange={event => change('discount', event.target.value)} /></dd></div><div><dt><label htmlFor="invoice-tax">{workspace.tax_label || 'Tax'} %</label></dt><dd><input id="invoice-tax" type="number" inputMode="decimal" min="0" max="100" step="any" placeholder="0" value={form.tax_rate} onChange={event => change('tax_rate', event.target.value)} /></dd></div>{totals.tax_amount > 0 && <div><dt>{workspace.tax_label || 'Tax'}</dt><dd>{formatMoney(totals.tax_amount)}</dd></div>}<div className="grand"><dt>Total</dt><dd>{formatMoney(totals.total)}</dd></div></dl></div>
    </section>
    <div className="form-actions"><button type="button" className="btn btn-sec" disabled={busy} onClick={onCancel}>Cancel</button>{invoice ? <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button> : <><button className="btn btn-sec" value="DRAFT" disabled={busy}>Save draft</button><button className="btn btn-primary" value="SENT" disabled={busy}>{busy ? 'Saving…' : `Issue ${noun}`}</button></>}</div>
  </form>;
}
