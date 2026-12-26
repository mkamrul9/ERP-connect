import { dbRun, dbAll, dbGet } from '../database/database.js';
import { emailPattern } from '../lib/validation.js';
import { getWorkspaceProfile } from './workspace-settings.js';
import { withWorkspaceOffset } from '../../shared/workspace.js';
export const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/** Sample accounts use addresses that belong to other people, so they never receive mail. */
const isDeliverable = (email: unknown): email is string => typeof email === 'string' && emailPattern.test(email.trim()) && !/@(erp\.com|erp-connect\.com|example\.(com|org|net))$/i.test(email.trim());
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
export const isEmailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);

/** Administrators of the current workspace, plus the member the message is about. */
export async function resolveMemberNotificationEmails(memberId?: number | string | null): Promise<string[]> {
  const people = await dbAll("SELECT email, notify_email FROM members WHERE role = 'Admin'");
  if (memberId && /^\d+$/.test(String(memberId))) {
    const member = await dbGet('SELECT email, notify_email FROM members WHERE id = ?', [Number(memberId)]);
    if (member) people.push(member);
  }
  return [...new Set(people.map(person => person.notify_email || person.email).filter(isDeliverable).map(email => email.trim()))];
}

/** Notification layout. Values come from records, so every one is escaped. */
export function buildNotificationHtml(title: string, rows: Array<{
  label: string;
  value: string;
}>, notice?: string): string {
  const cells = rows.map(row => `<tr><td style="padding:12px 0;border-bottom:1px solid #e8eaf0;color:#6b7280;font-size:14px;width:130px;vertical-align:top">${escapeHtml(row.label)}</td><td style="padding:12px 0;border-bottom:1px solid #e8eaf0;color:#111827;font-size:14px;font-weight:600">${escapeHtml(row.value)}</td></tr>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;background:#f5f6fa;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif"><table align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e8eaf0;border-radius:12px"><tr><td style="padding:28px"><h1 style="margin:0 0 18px;font-size:20px;line-height:1.35;color:#111827">${escapeHtml(title)}</h1><table width="100%" cellpadding="0" cellspacing="0">${cells}</table>${notice ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#6b7280">${escapeHtml(notice)}</p>` : ''}</td></tr></table></body></html>`;
}


export async function sendBrevoEmail(params: {
  to: string | string[];
  subject: string;
  htmlContent: string;
}): Promise<{ success: boolean; messageId?: string; error?: string; skipped?: boolean }> {
  const recipients = [params.to].flat().filter(isDeliverable);
  if (!recipients.length) return { success: false, skipped: true, error: 'No valid recipients' };
  if (!isEmailConfigured()) return { success: false, skipped: true, error: 'Email is not set up yet.' };
  try {
    const { company_name } = await getWorkspaceProfile();
    const response = await fetch(process.env.BREVO_API_URL || BREVO_API_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY! },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ sender: { name: company_name, email: process.env.BREVO_SENDER_EMAIL }, to: recipients.map(email => ({ email })), subject: params.subject, htmlContent: params.htmlContent })
    });
    if (response.ok) return { success: true, messageId: ((await response.json().catch(() => ({}))) as any).messageId };
    const error = await response.text();
    console.error(`[Email] The email service answered ${response.status}: ${error}`);
    return { success: false, error };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[Email] Could not reach the email service:', message);
    return { success: false, error: message };
  }
}
type ReminderEntity = 'tender' | 'task' | 'meeting' | 'credential' | 'leave';
interface ReminderDetails {
  entityId: number;
  recipientEmails: string[];
  title: string;
  rows: Array<{ label: string; value: string }>;
}
interface ReminderOffsets {
  reminderDays?: number | null | undefined;
  reminderHours?: number | null | undefined;
  reminderMinutes?: number | null | undefined;
}
const reminderKinds: Record<ReminderEntity, string> = { tender: 'Tender closing', task: 'Task deadline', meeting: 'Meeting', credential: 'Renewal', leave: 'Time off' };

/** Replaces the pending reminders of one record. Reminder times that already passed are left out. */
async function scheduleOffsetJobs(params: ReminderDetails & { entityType: ReminderEntity; targetDateTime: string | Date; offsets: { jobType: string; ms: number; label: string }[] }) {
  const target = params.targetDateTime instanceof Date ? params.targetDateTime : new Date(withWorkspaceOffset(String(params.targetDateTime)));
  await dbRun('DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?', [params.entityType, params.entityId, 'PENDING']);
  if (isNaN(target.getTime())) return;
  for (const offset of params.offsets) {
    const sendAt = new Date(target.getTime() - offset.ms);
    if (sendAt.getTime() <= Date.now()) continue;
    const subject = `${reminderKinds[params.entityType]} in ${offset.label}: ${params.title}`;
    for (const email of params.recipientEmails) {
      await dbRun(`INSERT INTO email_jobs (entity_type, entity_id, job_type, scheduled_at, recipient_email, subject, html_content, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`, [params.entityType, params.entityId, offset.jobType, sendAt.toISOString(), email, subject, buildNotificationHtml(subject, params.rows)]);
    }
  }
}
export async function schedule24And15HourReminders(params: ReminderDetails & { entityType: ReminderEntity; targetDateTime: string | Date }) {
  return scheduleOffsetJobs({ ...params, offsets: [24, 15].map(hours => ({ jobType: `${hours}h`, ms: hours * 3600000, label: `${hours} hours` })) });
}

/** Only the filled offsets create reminders. */
export async function scheduleCustomReminders(params: ReminderDetails & ReminderOffsets & { entityType: ReminderEntity; targetDateTime: string | Date }) {
  const units = [[params.reminderDays, 'd', 86400000, 'day'], [params.reminderHours, 'h', 3600000, 'hour'], [params.reminderMinutes, 'm', 60000, 'minute']] as const;
  const offsets = units.map(([value, suffix, size, unit]) => ({ amount: Number(value), suffix, size, unit })).filter(item => item.amount > 0).map(item => ({ jobType: `${item.amount}${item.suffix}`, ms: item.amount * item.size, label: `${item.amount} ${item.unit}${item.amount === 1 ? '' : 's'}` }));
  return scheduleOffsetJobs({ ...params, offsets });
}
export async function scheduleTenderReminders({ closingDateTime, ...params }: ReminderDetails & ReminderOffsets & { closingDateTime: string | Date }) {
  return scheduleCustomReminders({ ...params, entityType: 'tender', targetDateTime: closingDateTime });
}
export async function processDueEmailJobs() {
  const jobs = await dbAll("SELECT * FROM email_jobs WHERE status = 'PENDING' AND scheduled_at <= ? LIMIT 20", [new Date().toISOString()]);
  for (const job of jobs) {
    const result = await sendBrevoEmail({ to: job.recipient_email, subject: job.subject, htmlContent: job.html_content });
    await dbRun('UPDATE email_jobs SET status = ? WHERE id = ?', [result.success ? 'SENT' : result.skipped ? 'SKIPPED' : 'FAILED', job.id]);
  }
}
