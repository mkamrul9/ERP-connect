import type { CredentialForm } from '@/features/credentials/credential.types';
export const EMPTY_CREDENTIAL_FORM: CredentialForm = {
  name: '',
  username: '',
  url: '',
  expiry_date: '',
  last_changed_date: '',
  reminder_days: '',
  reminder_hours: '',
  reminder_minutes: ''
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
export const PRIMARY_BACKGROUND = 'var(--primary)';
