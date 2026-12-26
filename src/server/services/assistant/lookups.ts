/**
 * Questions about records. The model may choose the lookup, but filters are read from the person's own words
 * and the answer is written here, because small models misreport figures when they retell them.
 */
import { dbAll } from '../../database/database.js';
import type { SessionUser } from '../../middleware/authentication.js';
import { balanceDue, invoiceState, invoiceStateLabels } from '../../../shared/invoices.js';
import { formatMoney, withWorkspaceOffset, workspaceDate, workspaceTimeZone } from '../../../shared/workspace.js';
import { parseDbDate } from '../../lib/dates.js';
import { readInvoice } from '../../routes/invoices-routes.js';
import { dailyBrief } from './daily-brief.js';
import { openTasks } from './open-tasks.js';
import { spokenDates, spokenPeriod } from './spoken-dates.js';
export interface Lookup {
  name: string;
  description: string;
  activity: string;
  admin?: boolean;
  answer: (said: string, user: SessionUser) => Promise<string>;
}
const LIMIT = 15;
export const when = (value: string | Date) => (value instanceof Date ? value : new Date(withWorkspaceOffset(String(value)))).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: workspaceTimeZone() });
export const day = (value: unknown) => {
  const date = new Date(`${String(value ?? '').slice(0, 10)}T12:00:00Z`);
  return isNaN(date.getTime()) ? 'no date' : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`;
const list = (lines: string[]) => [...lines.slice(0, LIMIT).map(line => `- ${line}`), ...(lines.length > LIMIT ? [`- and ${lines.length - LIMIT} more`] : [])].join('\n');
const said_ = (said: string, pattern: RegExp) => pattern.test(said);

/** Words too common to identify one record. */
const GENERIC = new Set(['and', 'the', 'for', 'who', 'has', 'have', 'our', 'with', 'from', 'company', 'office', 'service', 'services', 'supply', 'supplies', 'group', 'limited', 'ltd', 'inc', 'demo', 'employee', 'software', 'other', 'new', 'team', 'website', 'monthly']);
const words = (value: unknown) => (String(value ?? '').toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) || []).filter(word => !GENERIC.has(word));

/** True when the message names this record, by any distinctive word in its name. */
export function mentions(said: string, name: unknown) {
  const spoken = new Set(words(said));
  return words(name).some(word => spoken.has(word));
}
function narrow<T>(rows: T[], said: string, name: (row: T) => unknown) {
  const named = rows.filter(row => mentions(said, name(row)));
  return named.length ? { rows: named, named: true } : { rows, named: false };
}
export const lookups: Lookup[] = [{
  name: 'today_summary',
  description: 'What needs attention today: late tasks, unpaid invoices, meetings, renewals and requests.',
  activity: 'Checking today',
  answer: async (_said, user) => {
    const items = await dailyBrief(user);
    return items.length ? `Here is what needs attention:\n${list(items.map(item => `**${item.title}**: ${item.detail}`))}` : 'Nothing needs attention right now.';
  }
}, {
  name: 'list_tasks',
  description: 'Open tasks, who has them and when they are due.',
  activity: 'Checking tasks',
  answer: async (said, user) => {
    const all = await openTasks(user);
    const mine = user.role !== 'Admin' || said_(said, /\bmy\b|\b(do|should|must|have) i\b|\bi (have|need|must|should)\b/i);
    const people = [...new Set(all.map(task => String(task.assignee || '')))].filter(name => name && mentions(said, name));
    const own = all.filter(task => people.length ? people.includes(task.assignee) : mine ? task.assigned_to === user.id : true);
    const late = said_(said, /\b(overdue|late|behind|missed)\b/i);
    const date = late ? undefined : spokenDates(said, workspaceDate())[0];
    const rows = own.filter(task => late ? task.overdue : date ? task.due && workspaceDate(task.due) === date : true);
    const what = `${late ? 'overdue' : 'open'} task`;
    const whose = `${people.length ? ` for ${people.join(' and ')}` : mine ? ' for you' : ''}${date ? ` due ${day(date)}` : ''}`;
    if (!rows.length) return `No ${what}s${whose}.`;
    return `**${count(rows.length, what)}${whose}**\n${list(rows.map(task => `**${task.title}** · ${people.length === 1 || mine ? '' : `${task.assignee || 'Unassigned'} · `}${task.due ? `due ${when(task.due)}` : 'no deadline'}${task.overdue && !late ? ' · late' : ''}${task.status === 'WIP' ? ' · in progress' : ''}`))}`;
  }
}, {
  name: 'my_time',
  description: 'The signed-in person’s own check-in today and their time-off requests.',
  activity: 'Checking your attendance and time off',
  answer: async (_said, user) => {
    const records = (await dbAll('SELECT action_type, timestamp FROM attendance WHERE member_id = ? ORDER BY id DESC LIMIT 10', [user.id])).map(row => ({ in: row.action_type === 'IN', at: parseDbDate(row.timestamp) })).filter(row => workspaceDate(row.at) === workspaceDate()).sort((a, b) => a.at.getTime() - b.at.getTime());
    const leaves = await dbAll('SELECT leave_type, start_date, end_date, status FROM leave_requests WHERE member_id = ? ORDER BY start_date DESC LIMIT 5', [user.id]);
    const today = records.length ? records.map(row => `${row.in ? 'checked in' : 'checked out'} at ${row.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: workspaceTimeZone() })}`).join(' and ') : 'have not checked in yet';
    return `Today you ${today}.${leaves.length ? `\n\nYour latest time-off requests:\n${list(leaves.map(leaveLine))}` : ''}`;
  }
}, {
  name: 'team_attendance',
  description: 'Which people have and have not checked in today.',
  activity: 'Checking today’s attendance',
  admin: true,
  answer: async () => {
    const members = await dbAll('SELECT id, name FROM members ORDER BY name');
    const from = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const present = new Set((await dbAll("SELECT member_id, timestamp FROM attendance WHERE action_type = 'IN' AND timestamp >= ?", [from])).filter(row => workspaceDate(parseDbDate(row.timestamp)) === workspaceDate()).map(row => row.member_id));
    const today = workspaceDate();
    const away = new Set((await dbAll("SELECT member_id FROM leave_requests WHERE status = 'APPROVED' AND start_date <= ? AND end_date >= ?", [today, today])).map(row => row.member_id));
    const names = (rows: { name: string }[]) => rows.map(row => row.name).join(', ') || 'nobody';
    const missing = members.filter(member => !present.has(member.id));
    return `**${present.size} of ${members.length} checked in today**\n${list([`Not checked in: ${names(missing.filter(member => !away.has(member.id)))}`, ...(away.size ? [`On approved leave: ${names(missing.filter(member => away.has(member.id)))}`] : []), `Checked in: ${names(members.filter(member => present.has(member.id)))}`])}`;
  }
}, {
  name: 'time_off_requests',
  description: 'The team’s leave and time-off requests.',
  activity: 'Checking time-off requests',
  admin: true,
  answer: async said => {
    const all = await dbAll('SELECT m.name AS person, l.leave_type, l.start_date, l.end_date, l.status FROM leave_requests l JOIN members m ON l.member_id = m.id ORDER BY l.start_date DESC');
    const state = said_(said, /\b(pending|waiting|review|approve|request)/i) ? 'PENDING' : '';
    const rows = narrow(all.filter(row => !state || row.status === state), said, row => row.person).rows;
    return rows.length ? `**${count(rows.length, `${state ? 'waiting ' : ''}time-off request`)}**\n${list(rows.map(row => `**${row.person}** · ${leaveLine(row)}`))}` : `No ${state ? 'waiting ' : ''}time-off requests.`;
  }
}, {
  name: 'expense_report',
  description: 'How much the company spent in a month or year, by category and department.',
  activity: 'Adding up expenses',
  admin: true,
  answer: async said => {
    const period = spokenPeriod(said, workspaceDate());
    const label = period.length === 4 ? period : new Date(`${period}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const all = (await dbAll('SELECT expense_head, company_name, amount FROM expenses WHERE expense_date LIKE ?', [`${period}%`])).map(row => ({ category: String(row.expense_head || 'Other'), business: String(row.company_name || 'Not specified'), amount: Number(row.amount) }));
    const picked = narrow(all, said, row => `${row.category} ${row.business}`);
    const total = (rows: typeof all) => formatMoney(rows.reduce((sum, row) => sum + row.amount, 0));
    const group = (key: 'category' | 'business') => [...new Set(picked.rows.map(row => row[key]))].map(name => ({ name, rows: picked.rows.filter(row => row[key] === name) })).map(item => ({ ...item, sum: item.rows.reduce((sum, row) => sum + row.amount, 0) })).sort((a, b) => b.sum - a.sum).map(item => `${item.name}: **${formatMoney(item.sum)}**`);
    if (!all.length) return `No expenses are recorded for ${label}.`;
    const businesses = group('business');
    return `**${total(picked.rows)}** ${picked.named ? 'matches your question' : 'spent'} in ${label}, across ${count(picked.rows.length, 'expense')}${picked.named ? ` (all spending: ${total(all)})` : ''}.\n${list(group('category'))}${businesses.length > 1 ? `\n\nBy department:\n${list(businesses)}` : ''}`;
  }
}, {
  name: 'list_invoices',
  description: 'Who owes the company money, and its invoices and quotes.',
  activity: 'Checking invoices',
  admin: true,
  answer: async said => {
    const all = (await dbAll('SELECT * FROM invoices ORDER BY issue_date DESC')).map(readInvoice).map(invoice => ({ ...invoice, state: invoiceState(invoice, workspaceDate()) }));
    const { rows, named } = narrow(all, said, row => row.customer_name);
    const who = named ? ` by ${[...new Set(rows.map(row => row.customer_name))].join(' and ')}` : '';
    const line = (row: typeof rows[number]) => `**${row.customer_name}** · ${row.number} · ${formatMoney(row.total)} · ${invoiceStateLabels[row.state]}`;
    if (said_(said, /\bquotes?\b|\bquotations?\b/i)) {
      const quotes = rows.filter(row => row.kind !== 'INVOICE');
      return quotes.length ? `**${count(quotes.length, 'quote')}**\n${list(quotes.map(line))}` : 'No quotes yet.';
    }
    const late = said_(said, /\b(overdue|late)\b/i);
    if (!late && said_(said, /\binvoices?\b/i) && !said_(said, /\b(ow(e|es|ed|ing)|unpaid|outstanding|due)\b/i)) return rows.length ? `**${count(rows.length, 'invoice or quote', 'invoices and quotes')}**\n${list(rows.map(line))}` : 'No invoices yet.';
    const unpaid = rows.filter(row => row.kind === 'INVOICE' && (late ? ['OVERDUE'] : ['SENT', 'PARTIAL', 'OVERDUE']).includes(row.state));
    if (!unpaid.length) return `Nothing is ${late ? 'overdue' : 'owed'}${who} right now.`;
    return `**${formatMoney(unpaid.reduce((sum, row) => sum + balanceDue(row), 0))} is ${late ? 'overdue' : 'still owed'}${who}**, on ${count(unpaid.length, 'invoice')}.\n${list(unpaid.map(row => `**${row.customer_name}** · ${formatMoney(balanceDue(row))} on ${row.number} · ${row.state === 'OVERDUE' ? 'overdue since' : 'due'} ${day(row.due_date)}`))}`;
  }
}, {
  name: 'list_customers',
  description: 'Customers and sales leads with contact details, status and value.',
  activity: 'Looking through customers',
  admin: true,
  answer: async said => {
    const all = await dbAll('SELECT company, contact, email, phone, status, value FROM customers WHERE archived = 0 ORDER BY value DESC');
    const state = ['Lead', 'Negotiation', 'Active', 'Lost'].find(value => new RegExp(`\\b${value}s?\\b`, 'i').test(said));
    const { rows } = narrow(all.filter(row => !state || row.status === state), said, row => `${row.company} ${row.contact}`);
    return rows.length ? `**${count(rows.length, 'customer')}${state ? ` (${state.toLowerCase()})` : ''}**\n${list(rows.map(row => [`**${row.company}**`, row.contact, row.email, row.phone, row.status, Number(row.value) ? formatMoney(row.value) : ''].filter(Boolean).join(' · ')))}` : 'No matching customers.';
  }
}, {
  name: 'list_meetings',
  description: 'Upcoming meetings, soonest first.',
  activity: 'Checking the calendar',
  admin: true,
  answer: async said => {
    const date = spokenDates(said, workspaceDate())[0];
    const all = (await dbAll('SELECT title, contact_name, scheduled_at FROM meetings')).map(row => ({ title: row.title, contact: row.contact_name, at: parseDbDate(row.scheduled_at) })).filter(row => date ? workspaceDate(row.at) === date : row.at.getTime() >= Date.now()).sort((a, b) => a.at.getTime() - b.at.getTime());
    const { rows } = narrow(all, said.replace(/\bmeetings?\b/gi, ' '), row => `${row.title} ${row.contact}`);
    const line = (row: typeof all[number]) => `**${row.title}**${row.contact ? ` with ${row.contact}` : ''} · ${when(row.at)}`;
    if (!rows.length) return date ? `No meetings on ${day(date)}.` : 'No upcoming meetings.';
    if (date) return `**${count(rows.length, 'meeting')} on ${day(date)}**\n${list(rows.map(line))}`;
    return `Next: ${line(rows[0]!)}${rows.length > 1 ? `\n\nAfter that:\n${list(rows.slice(1).map(line))}` : ''}`;
  }
}, {
  name: 'list_tenders',
  description: 'Tenders and bids with deadline, value and status.',
  activity: 'Checking tenders',
  admin: true,
  answer: async said => {
    const all = await dbAll('SELECT title, organization, submission_deadline, estimated_value, status FROM tenders ORDER BY submission_deadline');
    const label = (state: string) => String(state).replace('_', ' ').toLowerCase();
    const state = ['SUBMITTED', 'WON', 'LOST'].find(value => new RegExp(`\\b${value}\\b`, 'i').test(said));
    const everything = said_(said, /\ball\b/i);
    const named = narrow(all, said, row => `${row.title} ${row.organization}`);
    const rows = named.named ? named.rows : all.filter(row => state ? row.status === state : everything || ['UPCOMING', 'IN_PROGRESS'].includes(row.status));
    if (!rows.length) return `No ${state ? label(state) : 'open'} tenders.`;
    return `**${count(rows.length, `${named.named || everything ? '' : state ? `${label(state)} ` : 'open '}tender`)}**, earliest deadline first\n${list(rows.map(row => `**${row.title}** · ${row.organization ? `${row.organization} · ` : ''}closes ${day(workspaceDate(new Date(withWorkspaceOffset(String(row.submission_deadline)))))} · ${formatMoney(row.estimated_value)} · ${label(row.status)}`))}`;
  }
}, {
  name: 'list_renewals',
  description: 'Subscriptions, licences and domains with their expiry dates.',
  activity: 'Checking renewals',
  admin: true,
  answer: async said => {
    const { rows } = narrow(await dbAll('SELECT name, cost, expiry_date FROM credentials WHERE expiry_date IS NOT NULL ORDER BY expiry_date'), said, row => row.name);
    return rows.length ? `**${count(rows.length, 'renewal')}**, soonest first\n${list(rows.map(row => `**${row.name}** · ${row.expiry_date < workspaceDate() ? 'expired' : 'expires'} ${day(row.expiry_date)}${Number(row.cost) ? ` · ${formatMoney(row.cost)}` : ''}`))}` : 'No renewal dates are recorded.';
  }
}, {
  name: 'list_assets',
  description: 'Equipment such as laptops, who holds each item, and its condition.',
  activity: 'Checking inventory',
  admin: true,
  answer: async said => {
    const all = await dbAll('SELECT item, category, assigned_to, status, condition FROM assets WHERE archived = 0 ORDER BY item');
    const state = ['Available', 'In use', 'In repair', 'Retired'].find(value => said.toLowerCase().includes(value.toLowerCase().replace(/^in (?=repair)/, '')));
    const { rows } = narrow(all.filter(row => !state || row.status === state), said.replace(/\b(\w{3,})s\b/g, '$1 $1s'), row => `${row.item} ${row.category} ${row.assigned_to}`);
    return rows.length ? `**${count(rows.length, 'item')}**\n${list(rows.map(row => `**${row.item}** · ${row.assigned_to ? `with ${row.assigned_to}` : 'with nobody'} · ${String(row.status).toLowerCase()} · ${String(row.condition).toLowerCase()}`))}` : 'No matching equipment.';
  }
}];
function leaveLine(row: Record<string, any>) {
  return `${row.leave_type} · ${day(row.start_date)}${row.end_date && row.end_date !== row.start_date ? ` to ${day(row.end_date)}` : ''} · ${String(row.status).toLowerCase()}`;
}

/** Finds the page a question belongs to when it only names a record, as in "Who has the MacBook?". */
export async function lookupByName(said: string) {
  for (const [name, sql] of [['list_assets', 'SELECT item AS label FROM assets WHERE archived = 0'], ['list_tenders', 'SELECT title AS label FROM tenders'], ['list_renewals', 'SELECT name AS label FROM credentials'], ['list_customers', 'SELECT company AS label FROM customers WHERE archived = 0']] as const) {
    if ((await dbAll(sql)).some(row => mentions(said, row.label))) return name;
  }
  return null;
}
