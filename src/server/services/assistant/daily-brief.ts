import { dbAll } from '../../database/database.js';
import type { SessionUser } from '../../middleware/authentication.js';
import type { BriefItem } from '../../../shared/assistant.js';
import { formatMoney, workspaceDate, workspaceTimeZone } from '../../../shared/workspace.js';
import { balanceDue, invoiceState } from '../../../shared/invoices.js';
import { readInvoice } from '../../routes/invoices-routes.js';
import { parseDbDate } from '../../lib/dates.js';
import { openTasks } from './open-tasks.js';
const names = (rows: { label: string }[]) => rows.slice(0, 2).map(row => row.label).join(', ') + (rows.length > 2 ? ` and ${rows.length - 2} more` : '');
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What needs attention today. Calculated directly from records, so it works without a model. */
export async function dailyBrief(user: SessionUser): Promise<BriefItem[]> {
  const today = workspaceDate();
  const horizon = (days: number) => workspaceDate(new Date(Date.now() + days * 86400000));
  const items: BriefItem[] = [];
  const add = (key: string, tone: BriefItem['tone'], title: string, detail: string, href: string) => items.push({ key, tone, title, detail, href });
  const tasks = (await openTasks(user)).map(task => ({ ...task, label: task.title }));
  const overdue = tasks.filter(task => task.overdue);
  const due = tasks.filter(task => task.dueToday && !task.overdue);
  if (overdue.length) add('overdue-tasks', 'urgent', `${plural(overdue.length, 'task')} overdue`, names(overdue), '/dashboard?view=overdue');
  if (due.length) add('due-tasks', 'soon', `${plural(due.length, 'task')} due today`, names(due), '/dashboard');
  if (user.role === 'Admin') {
    const invoices = (await dbAll("SELECT * FROM invoices WHERE kind = 'INVOICE' AND status = 'SENT'")).map(readInvoice).filter(invoice => invoiceState(invoice, today) === 'OVERDUE');
    if (invoices.length) add('overdue-invoices', 'urgent', `${formatMoney(invoices.reduce((sum, invoice) => sum + balanceDue(invoice), 0))} in overdue invoices`, names(invoices.map(invoice => ({ label: invoice.customer_name }))), '/invoices?view=OVERDUE');
    const leaves = await dbAll("SELECT m.name AS label FROM leave_requests l JOIN members m ON l.member_id = m.id WHERE l.status = 'PENDING' ORDER BY l.start_date");
    if (leaves.length) add('leave', 'soon', `${plural(leaves.length, 'time-off request')} to review`, names([...new Map(leaves.map(row => [row.label, row])).values()]), '/hr?tab=leave');
    const meetings = (await dbAll('SELECT title AS label, scheduled_at FROM meetings ORDER BY scheduled_at')).map(row => ({ ...row, at: parseDbDate(row.scheduled_at) })).filter(row => row.at.getTime() > Date.now() && workspaceDate(row.at) === today);
    if (meetings.length) add('meetings', 'info', `${plural(meetings.length, 'meeting')} left today`, `Next: ${meetings[0]!.label} at ${meetings[0]!.at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: workspaceTimeZone() })}`, '/meetings');
    const tenders = (await dbAll("SELECT title AS label, submission_deadline FROM tenders WHERE status IN ('UPCOMING', 'IN_PROGRESS') ORDER BY submission_deadline")).filter(row => { const day = String(row.submission_deadline).slice(0, 10); return day >= today && day <= horizon(7); });
    if (tenders.length) add('tenders', 'soon', `${plural(tenders.length, 'tender')} closing this week`, names(tenders), '/tenders');
    const renewals = await dbAll('SELECT name AS label, expiry_date FROM credentials WHERE expiry_date IS NOT NULL AND expiry_date <= ? ORDER BY expiry_date', [horizon(14)]);
    const expired = renewals.filter(row => row.expiry_date < today);
    if (expired.length) add('expired', 'urgent', `${plural(expired.length, 'renewal')} expired`, names(expired), '/credentials');
    if (renewals.length > expired.length) add('renewals', 'soon', `${plural(renewals.length - expired.length, 'renewal')} due in two weeks`, names(renewals.filter(row => row.expiry_date >= today)), '/credentials');
  }
  const order = { urgent: 0, soon: 1, info: 2 };
  return items.sort((a, b) => order[a.tone] - order[b.tone]);
}
