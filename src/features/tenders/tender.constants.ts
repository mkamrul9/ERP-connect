import type { TenderForm } from '@/features/tenders/tender.types';
export const EMPTY_TENDER_FORM: TenderForm = {
  title: '',
  organization: '',
  tender_type: 'GOVT',
  published_date: '',
  submission_deadline: '',
  estimated_value: '',
  documents_url: '',
  notes: '',
  status: 'UPCOMING',
  reminder_days: '',
  reminder_hours: '',
  reminder_minutes: ''
};
export const fieldLabelStyle: React.CSSProperties = {
  fontSize: 'var(--ui-small)',
  color: 'var(--muted)',
  textTransform: 'uppercase',
  marginBottom: 2,
  fontWeight: 600,
  letterSpacing: '0.04em'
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
export const STATUS_LABELS: Record<string, string> = {
  UPCOMING: 'Upcoming',
  IN_PROGRESS: 'In Progress',
  SUBMITTED: 'Submitted',
  WON: 'Won',
  LOST: 'Lost'
};
