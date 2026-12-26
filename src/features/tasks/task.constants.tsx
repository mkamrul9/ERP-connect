import type { ActionMeta } from '@/features/tasks/task.types';
import { Phone, Mail, MessageSquare, Calendar, Bell, FileText, CreditCard, BookOpen, Briefcase } from 'lucide-react';
export const BLANK_ROW = {
  action_type: 'SMS',
  title: '',
  recipient: '',
  assigned_to: '',
  status: 'PENDING',
  deadline: '',
  notify_email: 0,
  reminder_days: '',
  reminder_hours: '',
  reminder_minutes: ''
};
export const ACTION_KEYS = ['CALL', 'CASE', 'DOC_SHARE', 'MAIL', 'MEETING', 'PAYMENT', 'REMINDER', 'SMS', 'STUDY'] as const;
export const ACTION_MAP: Record<string, ActionMeta> = {
  STUDY: {
    icon: <BookOpen size={14} />,
    label: 'Study'
  },
  CASE: {
    icon: <Briefcase size={14} />,
    label: 'Case'
  },
  CALL: {
    icon: <Phone size={14} />,
    label: 'Call'
  },
  DOC_SHARE: {
    icon: <FileText size={14} />,
    label: 'Documents Sharing'
  },
  MAIL: {
    icon: <Mail size={14} />,
    label: 'Mail'
  },
  MEETING: {
    icon: <Calendar size={14} />,
    label: 'Meeting'
  },
  PAYMENT: {
    icon: <CreditCard size={14} />,
    label: 'Payment'
  },
  REMINDER: {
    icon: <Bell size={14} />,
    label: 'Reminder'
  },
  SMS: {
    icon: <MessageSquare size={14} />,
    label: 'SMS'
  }
};
export const TEXT_COLOR = 'var(--text)';
export const PRIMARY_TINT = 'var(--primary-dim)';
export const PRIMARY_COLOR = 'var(--primary)';
export const MUTED_COLOR = 'var(--muted)';
export const fieldLabelStyle: React.CSSProperties = {
  fontSize: 'var(--ui-small)',
  color: MUTED_COLOR,
  textTransform: 'uppercase',
  marginBottom: 2,
  fontWeight: 600,
  letterSpacing: '0.04em'
};
export const fieldInputStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 7,
  color: TEXT_COLOR,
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
  color: TEXT_COLOR,
  fontWeight: 500,
  fontSize: 'var(--ui-label)',
  lineHeight: 1.25
};
export const fieldSelectStyle: React.CSSProperties = {
  ...fieldEditStyle,
  cursor: 'pointer'
};
export const PRIMARY_BACKGROUND = 'var(--primary)';
