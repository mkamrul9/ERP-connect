export interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
}
export type InvoiceKind = 'INVOICE' | 'QUOTE';
export interface Invoice {
  id: number;
  kind: InvoiceKind;
  number: string;
  customer_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_address: string;
  issue_date: string;
  due_date: string | null;
  status: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  amount_paid: number;
  notes: string;
  payments?: { id: number; amount: number; method: string; paid_on: string; note: string }[];
}
const cents = (value: number) => Math.round((value + Number.EPSILON) * 100);

/** The one calculation used by the editor preview and by the server. */
export function invoiceTotals(items: InvoiceItem[], discount: number, taxRate: number) {
  const subtotal = items.reduce((sum, item) => sum + cents(item.quantity * item.unit_price), 0);
  const reduction = Math.min(cents(discount), subtotal);
  const tax = Math.round((subtotal - reduction) * taxRate / 100);
  return { subtotal: subtotal / 100, discount: reduction / 100, tax_amount: tax / 100, total: (subtotal - reduction + tax) / 100 };
}
export const balanceDue = (invoice: Pick<Invoice, 'total' | 'amount_paid'>) => (cents(invoice.total) - cents(invoice.amount_paid)) / 100;
export function invoiceState(invoice: Pick<Invoice, 'kind' | 'status' | 'due_date' | 'total' | 'amount_paid'>, today: string) {
  if (['DRAFT', 'VOID', 'PAID', 'ACCEPTED', 'DECLINED'].includes(invoice.status)) return invoice.status;
  if (invoice.due_date && invoice.due_date < today) return invoice.kind === 'QUOTE' ? 'EXPIRED' : 'OVERDUE';
  return invoice.kind === 'INVOICE' && invoice.amount_paid > 0 ? 'PARTIAL' : 'SENT';
}
export const invoiceStateLabels: Record<string, string> = { DRAFT: 'Draft', SENT: 'Sent', PARTIAL: 'Partly paid', PAID: 'Paid', OVERDUE: 'Overdue', VOID: 'Void', ACCEPTED: 'Accepted', DECLINED: 'Declined', EXPIRED: 'Expired' };
