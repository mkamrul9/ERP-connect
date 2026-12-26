import type { ExpenseForm } from '@/features/finance/expense.types';
import { workspaceDate } from '@/shared/workspace';
export const EXPENSE_HEADS = ['Advertising & Promotion', 'Audit Fees', 'Bank Charges', 'Bonus/Festival Allowance', 'Business Travel', 'Client Meeting/Gift', 'Cloud Services (AWS/Server)', 'Conveyance', 'Customs Duty & Clearing', 'Depreciation', 'Donation & Subscription', 'Entertainment (Client/Staff)', 'Freelancer/Contractor Payment', 'Freight & Shipping', 'Fuel & Lubricants (Generator/Vehicle)', 'Hosting & Domain', 'Indenting Commission', 'Insurance (Cargo/Marine)', 'Internet & Telephone', 'LC (Letter of Credit) Charges', 'Legal & Professional Fees', 'Miscellaneous Expense', 'Office Rent', 'Office Supplies/Stationery', 'Overtime', 'Port/C&F Charges', 'Printing', 'Recruitment Cost', 'Repairs & Maintenance', 'Sample & Testing', 'Salaries & Wages', 'Security/Cleaning', 'Software Subscription/License', 'Staff Welfare', 'Tax & VAT', 'Tender Documentation Cost', 'Tools & Equipment (Laptop, etc.)', 'Trade License/Renewal', 'Training & Development', 'Utilities (Electricity, Gas, Water)', 'Vehicle Maintenance', 'Warehousing', 'Website/Social Media'];
export const EMPTY_EXPENSE_FORM: ExpenseForm = {
  // Read each time, so a form opened after midnight gets the new date.
  get date() {
    return workspaceDate();
  },
  company_name: '',
  expense_head: 'Other',
  description: '',
  amount: '',
  payment_method: 'Cash'
};
export const fieldInputStyle: React.CSSProperties = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 7,
  color: 'var(--text)',
  fontSize: 'var(--ui-label)',
  padding: '6px 9px',
  width: '100%',
  outline: 'none',
  fontFamily: 'inherit'
};
export const PRIMARY_TINT = 'var(--primary-dim)';
export const PRIMARY_COLOR = 'var(--primary)';
export const fieldLabelStyle: React.CSSProperties = {
  fontSize: 'var(--ui-small)',
  color: 'var(--muted)',
  textTransform: 'uppercase',
  marginBottom: 2,
  fontWeight: 600,
  letterSpacing: '0.04em'
};
export const fieldEditStyle: React.CSSProperties = {
  ...fieldInputStyle,
  border: '1px solid var(--border)'
};
export const fieldValueStyle: React.CSSProperties = {
  color: 'var(--text)',
  fontWeight: 500,
  fontSize: 'var(--ui-label)',
  lineHeight: 1.25
};
export const fieldSelectStyle: React.CSSProperties = {
  ...fieldEditStyle,
  cursor: 'pointer'
};
export const PRIMARY_BACKGROUND = 'var(--primary)';
