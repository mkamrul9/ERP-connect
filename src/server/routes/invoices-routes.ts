import type { Application } from 'express';
import { currentUser, requireRole } from '../middleware/authentication.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { formatMoney, workspaceDate } from '../../shared/workspace.js';
import { balanceDue, invoiceTotals } from '../../shared/invoices.js';
import type { Invoice, InvoiceItem } from '../../shared/invoices.js';
import { emailPattern } from '../lib/validation.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
const isDate = (value: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !isNaN(new Date(String(value)).getTime());

/** PostgreSQL returns exact decimals as text; the API always answers with numbers. */
export const readInvoice = (row: any): Invoice => ({ ...row, items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items, ...Object.fromEntries(['subtotal', 'discount', 'tax_rate', 'tax_amount', 'total', 'amount_paid'].map(key => [key, Number(row[key] || 0)])) });
export function registerInvoicesRoutes(app: Application) {
  const admin = requireRole('Admin');
  const find = async (id: unknown) => {
    const row = await dbGet('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!row) return null;
    const payments = await dbAll('SELECT id, amount, method, paid_on, note FROM invoice_payments WHERE invoice_id = ? ORDER BY paid_on, id', [id]);
    return { ...readInvoice(row), payments: payments.map(payment => ({ ...payment, amount: Number(payment.amount) })) };
  };
  const readBody = (body: any) => {
    const items: InvoiceItem[] = (Array.isArray(body.items) ? body.items : []).slice(0, 200).map((item: any) => ({ description: String(item?.description || '').trim().slice(0, 500), quantity: Number(item?.quantity), unit_price: Number(item?.unit_price) })).filter((item: InvoiceItem) => item.description || item.unit_price);
    const customer = String(body.customer_name || '').trim().slice(0, 200);
    const email = String(body.customer_email || '').trim();
    const discount = Number(body.discount || 0);
    const taxRate = Number(body.tax_rate || 0);
    let error = '';
    if (!customer) error = 'Choose or enter a customer.';else if (email && !emailPattern.test(email)) error = 'Enter a valid customer email.';else if (!isDate(body.issue_date)) error = 'Enter an issue date.';else if (body.due_date && (!isDate(body.due_date) || body.due_date < body.issue_date)) error = 'The due date must be on or after the issue date.';else if (!items.length) error = 'Add at least one line item.';else if (items.some(item => !item.description || !(item.quantity > 0) || !(item.unit_price >= 0) || !Number.isFinite(item.quantity * item.unit_price))) error = 'Every line needs a description, a quantity above zero, and a price.';else if (!(discount >= 0) || !(taxRate >= 0 && taxRate <= 100)) error = 'Check the discount and tax rate.';
    const totals = invoiceTotals(items, discount || 0, taxRate || 0);
    if (!error && totals.total > 999999999999) error = 'That total is too large.';
    return { error, totals, values: { customer_id: Number(body.customer_id) || null, customer_name: customer, customer_email: email, customer_address: String(body.customer_address || '').trim().slice(0, 500), issue_date: body.issue_date, due_date: body.due_date || null, items: JSON.stringify(items), subtotal: totals.subtotal, discount: totals.discount, tax_rate: taxRate, tax_amount: totals.tax_amount, total: totals.total, notes: String(body.notes || '').trim().slice(0, 2000) } };
  };
  const create = async (kind: string, status: string, values: Record<string, unknown>, author: number) => {
    // The unique index settles two people saving at the same moment; the loser takes the next number.
    for (let attempt = 0;; attempt++) {
      const seq = Number((await dbGet('SELECT COALESCE(MAX(seq), 0) AS last FROM invoices WHERE kind = ?', [kind])).last) + 1;
      const record = { ...values, kind, status, seq, number: `${kind === 'QUOTE' ? 'QUO' : 'INV'}-${String(seq).padStart(4, '0')}`, created_by: author };
      try {
        const { lastID } = await dbRun(`INSERT INTO invoices (${Object.keys(record).join(', ')}) VALUES (${Object.keys(record).map(() => '?').join(', ')})`, Object.values(record));
        return find(lastID);
      } catch (error) {
        if (attempt >= 4 || !/unique|duplicate/i.test(String(error))) throw error;
      }
    }
  };
  app.get('/api/invoices', admin, async (_req, res) => {
    res.json((await dbAll('SELECT * FROM invoices ORDER BY issue_date DESC, id DESC')).map(readInvoice));
  });
  app.get('/api/invoices/:id', admin, async (req, res) => {
    const invoice = await find(req.params.id);
    if (!invoice) return void res.status(404).json({ error: 'This document no longer exists.' });
    res.json(invoice);
  });
  app.post('/api/invoices', admin, async (req, res) => {
    const { error, values } = readBody(req.body || {});
    if (error) return void res.status(400).json({ error });
    res.status(201).json(await create(req.body.kind === 'QUOTE' ? 'QUOTE' : 'INVOICE', req.body.status === 'SENT' ? 'SENT' : 'DRAFT', values, currentUser(req).id));
  });
  app.patch('/api/invoices/:id', admin, async (req, res) => {
    const invoice = await find(req.params.id);
    if (!invoice) return void res.status(404).json({ error: 'This document no longer exists.' });
    if (req.body.status !== undefined && req.body.items === undefined) {
      const allowed = invoice.kind === 'QUOTE' ? ['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED'] : ['DRAFT', 'SENT', 'VOID'];
      if (!allowed.includes(req.body.status)) return void res.status(400).json({ error: 'Choose a valid status.' });
      if (invoice.kind === 'INVOICE' && invoice.amount_paid > 0) return void res.status(400).json({ error: 'Remove the recorded payments before changing this status.' });
      await dbRun('UPDATE invoices SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
      return void res.json(await find(req.params.id));
    }
    if (invoice.amount_paid > 0 || ['VOID', 'PAID'].includes(invoice.status)) return void res.status(400).json({ error: 'This document has payments or is closed, so its amounts can’t change.' });
    const { error, values } = readBody(req.body || {});
    if (error) return void res.status(400).json({ error });
    await dbRun(`UPDATE invoices SET ${Object.keys(values).map(key => `${key} = ?`).join(', ')} WHERE id = ?`, [...Object.values(values), req.params.id]);
    res.json(await find(req.params.id));
  });
  app.post('/api/invoices/:id/convert', admin, async (req, res) => {
    const quote = await find(req.params.id);
    if (!quote || quote.kind !== 'QUOTE') return void res.status(404).json({ error: 'This quote no longer exists.' });
    const { id: _id, kind: _kind, number: _number, status: _status, payments: _payments, ...rest } = quote as any;
    const { values } = readBody({ ...rest, issue_date: workspaceDate(), due_date: null, notes: rest.notes || `From quote ${quote.number}` });
    await dbRun("UPDATE invoices SET status = 'ACCEPTED' WHERE id = ?", [quote.id]);
    res.status(201).json(await create('INVOICE', 'DRAFT', values, currentUser(req).id));
  });
  const settle = async (invoice: Invoice) => {
    const paid = Number((await dbGet('SELECT COALESCE(SUM(amount), 0) AS paid FROM invoice_payments WHERE invoice_id = ?', [invoice.id])).paid);
    const status = balanceDue({ total: invoice.total, amount_paid: paid }) <= 0 ? 'PAID' : 'SENT';
    await dbRun('UPDATE invoices SET amount_paid = ?, status = ? WHERE id = ?', [Math.round(paid * 100) / 100, status, invoice.id]);
    return status;
  };
  app.post('/api/invoices/:id/payments', admin, async (req, res) => {
    const invoice = await find(req.params.id);
    if (!invoice || invoice.kind !== 'INVOICE') return void res.status(404).json({ error: 'This invoice no longer exists.' });
    if (invoice.status === 'VOID') return void res.status(400).json({ error: 'This invoice is void.' });
    const amount = Math.round(Number(req.body.amount) * 100) / 100;
    if (!(amount > 0)) return void res.status(400).json({ error: 'Enter an amount greater than zero.' });
    if (amount > balanceDue(invoice)) return void res.status(400).json({ error: `Only ${formatMoney(balanceDue(invoice))} is still due.` });
    const paidOn = req.body.paid_on || workspaceDate();
    if (!isDate(paidOn)) return void res.status(400).json({ error: 'Enter the payment date.' });
    await dbRun('INSERT INTO invoice_payments (invoice_id, amount, method, paid_on, note, created_by) VALUES (?, ?, ?, ?, ?, ?)', [invoice.id, amount, String(req.body.method || 'Bank transfer').slice(0, 60), paidOn, String(req.body.note || '').slice(0, 300), currentUser(req).id]);
    if ((await settle(invoice)) === 'PAID') void emitWorkflowEvent('INVOICE_PAID', { title: invoice.number, person: invoice.customer_name, details: formatMoney(invoice.total), link: `/invoices?record=${invoice.id}` });
    res.status(201).json(await find(invoice.id));
  });
  app.delete('/api/invoices/:id/payments/:payment', admin, async (req, res) => {
    const invoice = await find(req.params.id);
    if (!invoice) return void res.status(404).json({ error: 'This invoice no longer exists.' });
    await dbRun('DELETE FROM invoice_payments WHERE id = ? AND invoice_id = ?', [req.params.payment, invoice.id]);
    await settle(invoice);
    res.json(await find(invoice.id));
  });
  app.delete('/api/invoices/:id', admin, async (req, res) => {
    const invoice = await find(req.params.id);
    if (!invoice) return void res.status(404).json({ error: 'This document no longer exists.' });
    // Issued invoices stay in the books; they are voided instead of removed.
    if (invoice.kind === 'INVOICE' && invoice.status !== 'DRAFT') return void res.status(400).json({ error: 'Only drafts can be deleted. Void this invoice instead.' });
    await dbRun('DELETE FROM invoices WHERE id = ?', [invoice.id]);
    res.json({ ok: true });
  });
}
