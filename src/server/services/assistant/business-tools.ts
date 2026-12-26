/** Changes the assistant can prepare. Nothing here writes to the database: the person confirms each one first. */
import { dbAll } from '../../database/database.js';
import type { SessionUser } from '../../middleware/authentication.js';
import type { AssistantAction } from '../../../shared/assistant.js';
import { formatMoney, withWorkspaceOffset, workspaceDate } from '../../../shared/workspace.js';
import { day, lookups, mentions, when } from './lookups.js';
import { spokenDates, spokenTime } from './spoken-dates.js';
type Arguments = Record<string, unknown>;
interface Tool {
  name: string;
  description: string;
  activity: string;
  admin?: boolean;
  properties?: Record<string, { type: string; description: string; enum?: string[] }>;
  required?: string[];
  draft: (args: Arguments, user: SessionUser, said: string) => Promise<AssistantAction | string>;
}
const text = (value: unknown, limit = 200) => String(value ?? '').trim().slice(0, limit);
const isDate = (value: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !isNaN(new Date(String(value)).getTime());
const has = (value: unknown, query: unknown) => String(value ?? '').toLowerCase().includes(text(query).toLowerCase());

/** Dates written by the person win over the model's own reading of them. */
const saidDates = (said: string, past = false) => spokenDates(said, workspaceDate(), past);
const isPast = (date: string) => date.slice(0, 10) < workspaceDate();
const dateField = (description: string) => ({ type: 'string', description });
const actionTools: Tool[] = [{
  name: 'create_task',
  description: 'Prepare a new task for the user to confirm.',
  activity: 'Preparing a task',
  properties: { title: { type: 'string', description: 'What needs doing' }, assignee: { type: 'string', description: 'Team member name' }, deadline: dateField('Local date and time as YYYY-MM-DDTHH:MM'), priority: { type: 'string', enum: ['urgent', 'high', 'normal'], description: 'normal unless the user says otherwise' } },
  required: ['title'],
  draft: async (args, user, said) => {
    const spoken = text(args.title, 250).replace(/^(please\s+)?remind me to\s+/i, '').replace(/\s+(today|tonight|tomorrow|on \w+day)?(\s+at\s+[\d:.]+\s*(am|pm)?)?$/i, '');
    const title = spoken.charAt(0).toUpperCase() + spoken.slice(1);
    if (!title) return 'What is the task?';
    let person = { id: user.id, name: user.name };
    if (user.role === 'Admin' && text(args.assignee) && !/^(me|myself|i)$/i.test(text(args.assignee))) {
      const matches = (await dbAll('SELECT id, name FROM members ORDER BY name')).filter(member => has(member.name, args.assignee));
      const exact = matches.filter(member => member.name.toLowerCase() === text(args.assignee).toLowerCase());
      const found = exact.length === 1 ? exact : matches;
      if (found.length !== 1) return found.length ? `Several people match: ${found.map(member => member.name).join(', ')}. Which one do you mean?` : `Nobody named ${text(args.assignee)} is on the team. Who should do it?`;
      person = found[0];
    }
    const written = text(args.deadline);
    const time = spokenTime(said) || '17:00';
    const date = saidDates(said)[0] || (isDate(written.slice(0, 10)) ? written.slice(0, 10) : '');
    if (date && isPast(date)) return 'That deadline is in the past. Which day do you mean?';
    const deadline = date ? `${date}T${time}` : null;
    const instant = deadline ? new Date(withWorkspaceOffset(deadline)) : null;
    if (instant && isNaN(instant.getTime())) return 'When is it due?';
    const priority = ({ urgent: 'RED', red: 'RED', high: 'ORANGE', orange: 'ORANGE' } as Record<string, string>)[text(args.priority).toLowerCase()] || 'GREEN';
    return { kind: 'create_task', title: 'New task', summary: [{ label: 'Task', value: title }, { label: 'Assigned to', value: person.name }, { label: 'Due', value: instant ? when(instant) : 'No deadline' }, { label: 'Priority', value: { RED: 'Urgent', ORANGE: 'High', GREEN: 'Normal' }[priority]! }], body: { title, assigned_to: person.id, deadline: instant?.toISOString() ?? null, priority, status: 'PENDING', action_type: 'REMINDER', task_date: workspaceDate() } };
  }
}, {
  name: 'record_expense',
  description: 'Prepare an expense for the user to confirm.',
  activity: 'Preparing an expense',
  admin: true,
  properties: { amount: { type: 'number', description: 'Amount in the company currency' }, category: { type: 'string', description: 'For example Travel or Office supplies' }, description: { type: 'string', description: 'What it was for' }, business: { type: 'string', description: 'Department or business unit' }, date: dateField('YYYY-MM-DD, defaults to today') },
  required: ['amount', 'category'],
  draft: async (args, _user, said) => {
    const amount = Number(args.amount);
    if (!(amount > 0)) return 'How much was spent?';
    const date = saidDates(said, true)[0] || (isDate(args.date) ? text(args.date) : workspaceDate());
    const method = ['Cash', 'Card', 'Bank'].find(name => said.toLowerCase().includes(name.toLowerCase())) || 'Cash';
    // Reuse a category the company already has, so that reports stay tidy.
    const known = (await dbAll('SELECT expense_head, COUNT(*) AS used FROM expenses WHERE expense_head IS NOT NULL GROUP BY expense_head ORDER BY used DESC')).map(row => String(row.expense_head));
    const category = known.find(name => mentions(text(args.category), name)) || text(args.category) || 'Miscellaneous';
    const description = /^paid (by|with|in)\b/i.test(text(args.description)) ? '' : text(args.description, 500);
    const body = { amount, expense_head: category, description, company_name: text(args.business), expense_date: date, payment_method: method };
    return { kind: 'record_expense', title: 'New expense', summary: [{ label: 'Amount', value: formatMoney(amount) }, { label: 'Category', value: body.expense_head }, ...(body.description ? [{ label: 'For', value: body.description }] : []), { label: 'Date', value: day(date) }, { label: 'Paid by', value: body.payment_method }], body };
  }
}, {
  name: 'schedule_meeting',
  description: 'Prepare a meeting for the user to confirm.',
  activity: 'Preparing a meeting',
  admin: true,
  properties: { title: { type: 'string', description: 'Meeting subject' }, contact: { type: 'string', description: 'Who it is with' }, starts_at: dateField('Local date and time as YYYY-MM-DDTHH:MM') },
  required: ['title', 'starts_at'],
  draft: async (args, _user, said) => {
    const date = saidDates(said)[0] || text(args.starts_at).slice(0, 10);
    const time = spokenTime(said);
    if (!time) return 'What time does the meeting start?';
    const instant = new Date(withWorkspaceOffset(`${date}T${time}`));
    const contact = text(args.contact);
    const title = /^(a |the )?meeting$/i.test(text(args.title)) && contact ? `Meeting with ${contact}` : text(args.title);
    if (!title || isNaN(instant.getTime())) return 'What is the meeting about, and on which day and time?';
    if (isPast(date)) return 'That date is in the past. Which day do you mean?';
    return { kind: 'schedule_meeting', title: 'New meeting', summary: [{ label: 'Meeting', value: title }, ...(contact ? [{ label: 'With', value: contact }] : []), { label: 'When', value: when(instant) }], body: { title, contact_name: contact, scheduled_at: instant.toISOString() } };
  }
}, {
  name: 'add_customer',
  description: 'Prepare a customer or lead for the user to confirm.',
  activity: 'Preparing a customer',
  admin: true,
  properties: { company: { type: 'string', description: 'Company name' }, contact: { type: 'string', description: 'Contact person' }, email: { type: 'string', description: 'Email address' }, phone: { type: 'string', description: 'Phone number' }, value: { type: 'number', description: 'Opportunity value' } },
  required: ['company'],
  draft: async args => {
    const body = { company: text(args.company), contact: text(args.contact), email: text(args.email), phone: text(args.phone), value: Math.max(0, Number(args.value) || 0), status: 'Lead' };
    if (!body.company) return 'What is the company called?';
    return { kind: 'add_customer', title: 'New customer', summary: [{ label: 'Company', value: body.company }, ...(body.contact ? [{ label: 'Contact', value: body.contact }] : []), ...(body.email ? [{ label: 'Email', value: body.email }] : []), ...(body.phone ? [{ label: 'Phone', value: body.phone }] : []), ...(body.value ? [{ label: 'Value', value: formatMoney(body.value) }] : [])], body };
  }
}, {
  name: 'request_time_off',
  description: 'Prepare the signed-in person’s own time-off request for them to confirm.',
  activity: 'Preparing a time-off request',
  properties: { type: { type: 'string', enum: ['Sick', 'Casual', 'Annual'], description: 'Kind of leave' }, start_date: dateField('YYYY-MM-DD'), end_date: dateField('YYYY-MM-DD'), reason: { type: 'string', description: 'Optional reason' } },
  required: ['type', 'start_date'],
  draft: async (args, user, said) => {
    // People also report sick days afterwards, so only future kinds of leave must lie ahead.
    const type = ['Sick', 'Casual', 'Annual'].includes(text(args.type)) ? text(args.type) : 'Casual';
    const dates = saidDates(said).sort();
    const start = dates[0] || text(args.start_date);
    const end = dates.length ? dates.at(-1)! : isDate(args.end_date) ? text(args.end_date) : start;
    if (!isDate(start) || end < start) return 'What are the first and last days off?';
    if (type !== 'Sick' && isPast(start)) return 'Those days are in the past. Which days do you mean?';
    return { kind: 'request_time_off', title: 'Time-off request', summary: [{ label: 'Type', value: type }, { label: 'From', value: day(start) }, { label: 'To', value: day(end) }, ...(text(args.reason) ? [{ label: 'Reason', value: text(args.reason) }] : [])], body: { member_id: user.id, leave_type: type, start_date: start, end_date: end, reason: text(args.reason, 500) } };
  }
}];
const permitted = (user: SessionUser) => (tool: { admin?: boolean }) => !tool.admin || user.role === 'Admin';
export const toolDefinitions = (user: SessionUser) => [...lookups.map(lookup => ({ ...lookup, properties: {}, required: [] })), ...actionTools].filter(permitted(user)).map(({ name, description, properties = {}, required = [] }) => ({ type: 'function' as const, function: { name, description, parameters: { type: 'object', properties, required } } }));
export const isLookup = (name: string) => lookups.some(tool => tool.name === name);
export const toolNames = [...lookups, ...actionTools].map(tool => tool.name);
export const toolActivity = (name: string) => [...lookups, ...actionTools].find(tool => tool.name === name)?.activity || 'Working';

/** Permission is checked again here because a model can ask for any name. */
export async function runTool(name: string, args: Arguments, user: SessionUser, said = ''): Promise<{ result: string; action?: AssistantAction; question?: boolean }> {
  // A reminder is a task with a deadline, even when a model reads it as a meeting.
  if (name === 'schedule_meeting' && /\bremind me\b|মনে করিয়ে|মনে করিয়ে/i.test(said)) return runTool('create_task', { title: args.title, deadline: args.starts_at }, user, said);
  const lookup = lookups.filter(permitted(user)).find(tool => tool.name === name);
  if (lookup) return { result: await lookup.answer(said, user) };
  const writer = actionTools.filter(permitted(user)).find(tool => tool.name === name);
  if (!writer) return { result: 'That information is not available to this user.' };
  const drafted = await writer.draft(args, user, said);
  if (typeof drafted === 'string') return { result: drafted, question: true };
  return { action: drafted, result: 'A confirmation card is now on screen. Nothing is saved until the user presses Confirm. Tell them briefly to review it.' };
}
