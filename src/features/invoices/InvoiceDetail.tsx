'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { ArrowLeft, Pencil, Printer, Trash2 } from 'lucide-react';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';
import { balanceDue, invoiceState, invoiceStateLabels } from '@/shared/invoices';
import type { Invoice } from '@/shared/invoices';
import { formatMoney, workspaceCurrency, workspaceDate } from '@/shared/workspace';
import InvoiceDocument, { longDate } from './InvoiceDocument';
import { stateTone } from './invoice.utils';
export default function InvoiceDetail({ invoice, onChange, onBack, onEdit, notify }: { invoice: Invoice; onChange: (invoice: Invoice | null) => void; onBack: () => void; onEdit: () => void; notify: (text: string) => void }) {
  const [dialog, setDialog] = useState<'payment' | 'remove' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState({ amount: '', method: 'Bank transfer', paid_on: workspaceDate(), note: '' });
  const quote = invoice.kind === 'QUOTE';
  const state = invoiceState(invoice, workspaceDate());
  const unpaid = !quote && ['SENT', 'PARTIAL', 'OVERDUE'].includes(state);
  const draft = invoice.status === 'DRAFT';
  const run = async (action: () => Promise<Invoice | null>, message: string) => {
    setBusy(true);
    setError('');
    try {
      onChange(await action());
      setDialog(null);
      notify(message);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const setStatus = (status: string, message: string) => run(() => api(`/api/invoices/${invoice.id}`, 'PATCH', { status }), message);
  const pay = (event: FormEvent) => {
    event.preventDefault();
    void run(() => api(`/api/invoices/${invoice.id}/payments`, 'POST', payment), 'Payment recorded.');
  };
  const removable = draft || quote;
  return <div className="invoice-detail">
    <div className="invoice-bar"><button className="btn-text" onClick={onBack}><ArrowLeft size={16} />All documents</button><h1>{invoice.number}</h1><span className={`status-pill ${stateTone(state)}`}>{invoiceStateLabels[state]}</span><div className="page-intro-actions">
      {draft && <button className="btn btn-primary" disabled={busy} onClick={() => setStatus('SENT', quote ? 'Quote issued.' : 'Invoice issued.')}>Mark as sent</button>}
      {quote && ['SENT', 'EXPIRED', 'ACCEPTED'].includes(state) && <button className="btn btn-primary" disabled={busy} onClick={() => run(() => api(`/api/invoices/${invoice.id}/convert`, 'POST', {}), 'Draft invoice created from the quote.')}>Create invoice</button>}
      {quote && state === 'SENT' && <button className="btn btn-sec" disabled={busy} onClick={() => setStatus('DECLINED', 'Quote marked as declined.')}>Declined</button>}
      {unpaid && <button className="btn btn-primary" onClick={() => {
        setPayment(previous => ({ ...previous, amount: String(balanceDue(invoice)) }));
        setError('');
        setDialog('payment');
      }}>Record payment</button>}
      <button className="btn btn-sec" onClick={() => window.print()}><Printer size={16} />Print or save PDF</button>
      {invoice.amount_paid === 0 && !['VOID', 'PAID'].includes(invoice.status) && <button className="icon-button" onClick={onEdit} aria-label="Edit" title="Edit"><Pencil size={17} /></button>}
      {(removable || unpaid && invoice.amount_paid === 0) && <button className="icon-button" onClick={() => {
        setError('');
        setDialog('remove');
      }} aria-label={removable ? 'Delete' : 'Void'} title={removable ? 'Delete' : 'Void'}><Trash2 size={17} /></button>}
    </div></div>
    {error && !dialog && <div className="form-error" role="alert">{error}</div>}
    <InvoiceDocument invoice={invoice} />
    {!!invoice.payments?.length && <section className="overview-panel payment-list"><div className="panel-heading"><h2>Payments received</h2></div><ul>{invoice.payments.map(item => <li key={item.id}><span><strong>{formatMoney(item.amount)}</strong><small>{item.method} · {longDate(item.paid_on)}{item.note && ` · ${item.note}`}</small></span><button className="btn-text" disabled={busy} onClick={() => run(() => api(`/api/invoices/${invoice.id}/payments/${item.id}`, 'DELETE'), 'Payment removed.')}>Remove</button></li>)}</ul></section>}
    {dialog === 'payment' && <Dialog title="Record payment" onClose={() => setDialog(null)}><form onSubmit={pay}>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-grid"><label className="form-field">Amount ({workspaceCurrency()})<input type="number" inputMode="decimal" min="0.01" step="0.01" max={balanceDue(invoice)} required value={payment.amount} onChange={event => setPayment({ ...payment, amount: event.target.value })} /><small>{formatMoney(balanceDue(invoice))} is due</small></label><label className="form-field">Received on<input type="date" required value={payment.paid_on} onChange={event => setPayment({ ...payment, paid_on: event.target.value })} /></label><label className="form-field">Method<select value={payment.method} onChange={event => setPayment({ ...payment, method: event.target.value })}>{['Bank transfer', 'Cash', 'Card', 'Mobile payment', 'Cheque', 'Other'].map(method => <option key={method}>{method}</option>)}</select></label><label className="form-field">Reference<input maxLength={300} placeholder="Optional" value={payment.note} onChange={event => setPayment({ ...payment, note: event.target.value })} /></label></div><div className="dialog-footer"><button type="button" className="btn btn-sec" onClick={() => setDialog(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Record payment'}</button></div></form></Dialog>}
    {dialog === 'remove' && <Dialog title={removable ? `Delete ${invoice.number}?` : `Void ${invoice.number}?`} onClose={() => setDialog(null)}>{error && <div className="form-error" role="alert">{error}</div>}<p className="dialog-note">{removable ? 'It will be removed permanently.' : 'It stays in your records, marked as void, and no longer counts as money owed.'}</p><div className="dialog-footer"><button className="btn btn-sec" onClick={() => setDialog(null)}>Keep it</button><button className="btn btn-danger" disabled={busy} onClick={() => removable ? run(async () => {
        await api(`/api/invoices/${invoice.id}`, 'DELETE');
        return null;
      }, `${invoice.number} deleted.`) : setStatus('VOID', `${invoice.number} is void.`)}>{removable ? 'Delete' : 'Void invoice'}</button></div></Dialog>}
  </div>;
}
