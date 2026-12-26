import { workspaceInput, workspaceInstant, workspaceTimeZone } from '@/shared/workspace';
import type { Tender } from '@/features/tenders/tender.types';
import type { TenderForm } from '@/features/tenders/tender.types';
export function tenderToForm(t: Tender): TenderForm {
  return {
    title: t.title || '',
    organization: t.organization || '',
    tender_type: t.tender_type || 'GOVT',
    published_date: t.published_date ? String(t.published_date).slice(0, 10) : '',
    submission_deadline: workspaceInput(t.submission_deadline),
    estimated_value: t.estimated_value != null ? String(t.estimated_value) : '',
    documents_url: t.documents_url || '',
    notes: t.notes || '',
    status: t.status || 'UPCOMING',
    reminder_days: t.reminder_days != null && Number(t.reminder_days) > 0 ? String(t.reminder_days) : '',
    reminder_hours: t.reminder_hours != null && Number(t.reminder_hours) > 0 ? String(t.reminder_hours) : '',
    reminder_minutes: t.reminder_minutes != null && Number(t.reminder_minutes) > 0 ? String(t.reminder_minutes) : ''
  };
}
export function buildPayload(form: TenderForm) {
  const remDays = form.reminder_days.trim() === '' ? null : Number(form.reminder_days);
  const remHours = form.reminder_hours.trim() === '' ? null : Number(form.reminder_hours);
  const remMins = form.reminder_minutes.trim() === '' ? null : Number(form.reminder_minutes);
  const hasReminder = remDays != null && remDays > 0 || remHours != null && remHours > 0 || remMins != null && remMins > 0;
  return {
    title: form.title.trim(),
    organization: form.organization.trim(),
    tender_type: form.tender_type,
    published_date: form.published_date || null,
    submission_deadline: workspaceInstant(form.submission_deadline).toISOString(),
    estimated_value: parseFloat(form.estimated_value) || 0,
    documents_url: form.documents_url.trim(),
    notes: form.notes.trim(),
    status: form.status,
    reminder_days: remDays,
    reminder_hours: remHours,
    reminder_minutes: remMins,
    notify_email: hasReminder ? 1 : 0
  };
}
export function fmtDate(iso?: string) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return iso;
  }
}
export function fmtDeadline(iso: string) {
  try {
    return workspaceInstant(iso).toLocaleString('en-GB', {
      timeZone: workspaceTimeZone(),
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}
