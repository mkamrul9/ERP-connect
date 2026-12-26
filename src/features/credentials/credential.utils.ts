import type { Credential } from '@/features/credentials/credential.types';
import type { CredentialForm } from '@/features/credentials/credential.types';
export function credentialToForm(c: Credential): CredentialForm {
  return {
    name: c.name || '',
    username: c.username || '',
    url: c.url || '',
    expiry_date: c.expiry_date ? String(c.expiry_date).slice(0, 10) : '',
    last_changed_date: c.last_changed_date ? String(c.last_changed_date).slice(0, 10) : '',
    reminder_days: c.reminder_days != null && Number(c.reminder_days) > 0 ? String(c.reminder_days) : '',
    reminder_hours: c.reminder_hours != null && Number(c.reminder_hours) > 0 ? String(c.reminder_hours) : '',
    reminder_minutes: c.reminder_minutes != null && Number(c.reminder_minutes) > 0 ? String(c.reminder_minutes) : ''
  };
}
export function buildPayload(form: CredentialForm) {
  const remDays = form.reminder_days.trim() === '' ? null : Number(form.reminder_days);
  const remHours = form.reminder_hours.trim() === '' ? null : Number(form.reminder_hours);
  const remMins = form.reminder_minutes.trim() === '' ? null : Number(form.reminder_minutes);
  const hasReminder = remDays != null && remDays > 0 || remHours != null && remHours > 0 || remMins != null && remMins > 0;
  return {
    name: form.name.trim(),
    username: form.username.trim(),
    url: form.url.trim(),
    expiry_date: form.expiry_date || null,
    last_changed_date: form.last_changed_date || null,
    reminder_days: remDays,
    reminder_hours: remHours,
    reminder_minutes: remMins,
    notify_email: hasReminder ? 1 : 0,
    cred_type: 'OTHER'
  };
}
export function fmtDate(iso?: string) {
  if (!iso) return '—';
  try {
    const [y, m, d] = iso.split('-');
    if (y && m && d) return `${d}-${m}-${y}`;
    return iso;
  } catch {
    return iso;
  }
}
