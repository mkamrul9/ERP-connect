import { workspaceInput, workspaceInstant, workspaceTimeZone } from '@/shared/workspace';
import type { Meeting } from '@/features/meetings/meeting.types';
import type { MeetingForm } from '@/features/meetings/meeting.types';
export function meetingToForm(m: Meeting): MeetingForm {
  return {
    title: m.title || '',
    contact_name: m.contact_name || '',
    scheduled_at: workspaceInput(m.scheduled_at),
    reminder_days: m.reminder_days != null && Number(m.reminder_days) > 0 ? String(m.reminder_days) : '',
    reminder_hours: m.reminder_hours != null && Number(m.reminder_hours) > 0 ? String(m.reminder_hours) : '',
    reminder_minutes: m.reminder_minutes != null && Number(m.reminder_minutes) > 0 ? String(m.reminder_minutes) : ''
  };
}
export function buildPayload(form: MeetingForm) {
  const remDays = form.reminder_days.trim() === '' ? null : Number(form.reminder_days);
  const remHours = form.reminder_hours.trim() === '' ? null : Number(form.reminder_hours);
  const remMins = form.reminder_minutes.trim() === '' ? null : Number(form.reminder_minutes);
  const hasReminder = remDays != null && remDays > 0 || remHours != null && remHours > 0 || remMins != null && remMins > 0;
  return {
    title: form.title.trim(),
    contact_name: form.contact_name.trim(),
    scheduled_at: workspaceInstant(form.scheduled_at).toISOString(),
    reminder_days: remDays,
    reminder_hours: remHours,
    reminder_minutes: remMins,
    notify_email: hasReminder ? 1 : 0
  };
}
export function fmtDateTime(iso?: string) {
  if (!iso) return '—';
  try {
    return workspaceInstant(iso).toLocaleString('en-GB', {
      timeZone: workspaceTimeZone(),
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}
