import type { ExpenseForm } from '@/features/finance/expense.types';
import { EMPTY_EXPENSE_FORM, EXPENSE_HEADS } from '@/features/finance/expense.constants';
export function expenseToForm(exp: any): ExpenseForm {
  return {
    date: exp.expense_date || EMPTY_EXPENSE_FORM.date,
    company_name: normalizeBusiness(exp.company_name),
    expense_head: exp.expense_head || EXPENSE_HEADS[0]!,
    description: exp.description || '',
    amount: String(exp.amount ?? ''),
    payment_method: exp.payment_method || 'Cash'
  };
}
export function normalizeBusiness(v?: string) {
  return (v || '').trim();
}
export function fmtDate(iso?: string) {
  if (!iso) return '—';
  try {
    const [y, m, d] = iso.split('-');
    if (y && m && d) return `${d}-${m}-${y}`;
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return iso;
  }
}
