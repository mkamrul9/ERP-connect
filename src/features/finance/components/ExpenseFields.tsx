'use client';

import type { ExpenseForm } from '@/features/finance/expense.types';
import { FieldLabel } from '@/features/finance/components/FieldLabel';
import { fieldEditStyle, fieldValueStyle, fieldSelectStyle, EXPENSE_HEADS } from '@/features/finance/expense.constants';
import { fmtDate, normalizeBusiness } from '@/features/finance/expense.utils';
import { formatMoney, workspaceCurrency } from '@/shared/workspace';
export function ExpenseFields({
  form,
  editMode,
  onChange,
  viewSource
}: {
  form: ExpenseForm;
  editMode: boolean;
  onChange: (field: keyof ExpenseForm, val: string) => void;
  viewSource?: any;
}) {
  const v = viewSource;
  return <div style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  }}>
      <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 8
    }}>
        <div>
          <FieldLabel>Date</FieldLabel>
          {editMode ? <input aria-label="Expense date" type="date" value={form.date} onChange={e => onChange('date', e.target.value)} style={{
          ...fieldEditStyle
        }} /> : <div style={fieldValueStyle}>{fmtDate(v?.expense_date)}</div>}
        </div>
        <div>
          <FieldLabel optional>Business or department</FieldLabel>
          {editMode ? <input aria-label="Business or department" value={form.company_name} onChange={event => onChange('company_name', event.target.value)} placeholder="e.g. Main office" style={fieldEditStyle} /> : <div style={fieldValueStyle}>{normalizeBusiness(v?.company_name)}</div>}
        </div>
      </div>

      <div>
        <FieldLabel>Category</FieldLabel>
        {editMode ? <><input aria-label="Expense category" list="expense-categories" value={form.expense_head} onChange={event => onChange('expense_head', event.target.value)} style={fieldEditStyle} /><datalist id="expense-categories">{['Office supplies', 'Travel', 'Rent', 'Utilities', 'Software', 'Salaries', 'Equipment', 'Marketing', 'Other', ...EXPENSE_HEADS].map(category => <option key={category} value={category} />)}</datalist></> : <div style={fieldValueStyle}>{v?.expense_head || '—'}</div>}
      </div>

      <div>
        <FieldLabel optional>Description</FieldLabel>
        {editMode ? <textarea aria-label="Description" value={form.description} onChange={e => onChange('description', e.target.value)} rows={2} placeholder="Short details..." style={{
        ...fieldEditStyle,
        resize: 'none'
      }} /> : <div style={{
        ...fieldValueStyle,
        whiteSpace: 'pre-wrap'
      }}>{v?.description || '—'}</div>}
      </div>

      <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 8
    }}>
        <div>
          <FieldLabel>Amount ({workspaceCurrency()})</FieldLabel>
          {editMode ? <input aria-label="Amount" type="number" min={0} step="0.01" inputMode="decimal" value={form.amount} onChange={e => onChange('amount', e.target.value)} style={fieldEditStyle} placeholder="0" /> : <div style={fieldValueStyle}>{formatMoney(v?.amount)}</div>}
        </div>
        <div>
          <FieldLabel>Payment</FieldLabel>
          {editMode ? <select aria-label="Payment method" value={form.payment_method} onChange={e => onChange('payment_method', e.target.value)} style={fieldSelectStyle}>
              <option value="Cash">Cash</option>
              <option value="Bank transfer">Bank transfer</option><option value="Card">Card</option><option value="Mobile payment">Mobile payment</option><option value="Cheque">Cheque</option><option value="Other">Other</option>
            </select> : <div style={fieldValueStyle}>{v?.payment_method || '—'}</div>}
        </div>
      </div>
    </div>;
}
