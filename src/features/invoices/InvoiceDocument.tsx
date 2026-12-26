'use client';

import { useAuth } from '@/providers/AuthProvider';
import { balanceDue } from '@/shared/invoices';
import type { Invoice } from '@/shared/invoices';
import { formatMoney } from '@/shared/workspace';
export const longDate = (value: string | null) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

/** The customer's copy. The same markup is shown on screen and printed. */
export default function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  const { workspace } = useAuth();
  const quote = invoice.kind === 'QUOTE';
  return <article className="invoice-paper">
    <header><div><strong className="paper-company">{workspace.company_name}</strong><address>{[workspace.company_address, workspace.company_phone, workspace.company_email, workspace.tax_id && `${workspace.tax_label} ${workspace.tax_id}`].filter(Boolean).map(line => <span key={line}>{line}</span>)}</address></div><div className="paper-title"><h2>{quote ? 'Quote' : 'Invoice'}</h2><span>{invoice.number}</span></div></header>
    <section className="paper-meta"><div><h3>{quote ? 'Prepared for' : 'Bill to'}</h3><strong>{invoice.customer_name}</strong>{invoice.customer_address && <p>{invoice.customer_address}</p>}{invoice.customer_email && <p>{invoice.customer_email}</p>}</div><dl><div><dt>Issued</dt><dd>{longDate(invoice.issue_date)}</dd></div><div><dt>{quote ? 'Valid until' : 'Due'}</dt><dd>{longDate(invoice.due_date)}</dd></div></dl></section>
    <table className="paper-items"><thead><tr><th>Description</th><th>Quantity</th><th>Price</th><th>Amount</th></tr></thead><tbody>{invoice.items.map((item, index) => <tr key={index}><td>{item.description}</td><td>{item.quantity}</td><td>{formatMoney(item.unit_price)}</td><td>{formatMoney(item.quantity * item.unit_price)}</td></tr>)}</tbody></table>
    <dl className="totals"><div><dt>Subtotal</dt><dd>{formatMoney(invoice.subtotal)}</dd></div>{invoice.discount > 0 && <div><dt>Discount</dt><dd>−{formatMoney(invoice.discount)}</dd></div>}{invoice.tax_amount > 0 && <div><dt>{workspace.tax_label} {invoice.tax_rate}%</dt><dd>{formatMoney(invoice.tax_amount)}</dd></div>}<div className="grand"><dt>Total</dt><dd>{formatMoney(invoice.total)}</dd></div>{!quote && invoice.amount_paid > 0 && <><div><dt>Paid</dt><dd>−{formatMoney(invoice.amount_paid)}</dd></div><div className="grand"><dt>Balance due</dt><dd>{formatMoney(balanceDue(invoice))}</dd></div></>}</dl>
    {(invoice.notes || workspace.invoice_footer) && <footer>{invoice.notes && <p>{invoice.notes}</p>}{workspace.invoice_footer && <p>{workspace.invoice_footer}</p>}</footer>}
  </article>;
}
