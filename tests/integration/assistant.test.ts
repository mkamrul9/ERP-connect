import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import { workspaceDate } from '../../src/shared/workspace.js';
import { startWorkspace } from '../support/workspace.js';

// Speaks the Ollama protocol. Each test queues the replies the model should give.
type Reply = { content?: string[]; tool_calls?: { function: { name: string; arguments: object } }[] };
const replies: Reply[] = [];
const requests: any[] = [];
let capabilities = ['completion', 'tools', 'thinking'];
const model = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => body += chunk).on('end', () => {
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen3:4b', size: 2500000000 }, { name: 'plain:1b', size: 900000000 }] }));
    if (req.url === '/api/show') return res.end(JSON.stringify({ capabilities: JSON.parse(body).model === 'plain:1b' ? ['completion'] : capabilities }));
    if (req.url === '/api/chat') {
      requests.push(JSON.parse(body));
      const reply = requests.at(-1).options.num_predict ? { content: [''] } : replies.shift() || { content: ['Nothing queued'] };
      for (const content of reply.content || []) res.write(JSON.stringify({ message: { role: 'assistant', content } }) + '\n');
      return res.end(JSON.stringify({ message: { role: 'assistant', content: '', ...(reply.tool_calls ? { tool_calls: reply.tool_calls } : {}) }, done: true }) + '\n');
    }
    res.statusCode = 404;
    res.end('{}');
  });
});
await new Promise<void>(resolve => model.listen(0, '127.0.0.1', resolve));
const workspace = await startWorkspace();
const { request, token, database } = workspace;
const admin = token(50);
const employee = token(51);
before(async () => {
  await workspace.addMember({ id: 50, role: 'Admin', name: 'Alex Morgan' });
  await workspace.addMember({ id: 51, name: 'Sam Lee' });
  await database.dbRun("INSERT INTO expenses (tenant_id, expense_head, amount, expense_date) VALUES (1, 'Travel', 1250, '2026-10-05')");
  await database.dbRun("INSERT INTO tasks (tenant_id, title, assigned_to, status, task_date, deadline) VALUES (1, 'Late report', 51, 'PENDING', '2026-01-02', '2026-01-02T09:00:00Z')");
  await database.dbRun("INSERT INTO tasks (tenant_id, title, assigned_to, status, task_date, deadline) VALUES (1, 'Admin only item', 50, 'PENDING', '2026-01-02', '2026-01-02T09:00:00Z')");
});
after(async () => {
  model.closeAllConnections();
  model.close();
  await workspace.stop();
});
beforeEach(() => void (replies.length = 0));
const answerOf = (events: any[]) => events.filter(event => event.type === 'text').map(event => event.text).join('');
const call = (name: string, args: object = {}): Reply => ({ tool_calls: [{ function: { name, arguments: args } }] });
async function ask(content: string, auth = admin, earlier: string[] = []) {
  const messages = [...earlier, content].map((text, index) => ({ role: index % 2 ? 'assistant' : 'user', content: text }));
  const response = await request('assistant/chat', 'POST', { messages }, auth);
  return { ...response, events: response.text.split('\n').filter(Boolean).map(line => JSON.parse(line)) };
}

test('the assistant reports clearly when no local AI is running', async () => {
  await request('assistant/settings', 'PUT', { url: 'http://127.0.0.1:9' }, admin);
  const status = await request('assistant/status', 'GET', undefined, admin);
  assert.deepEqual([status.data.online, status.data.ready], [false, false]);
  assert.equal((await ask('Hello')).status, 503);
  assert.equal((await request('assistant/settings', 'PUT', { url: 'http://127.0.0.1:9' }, employee)).status, 403);
  assert.equal((await request('assistant/settings', 'PUT', { url: 'file:///etc/passwd' }, admin)).status, 400);
});
test('it writes from real records and hides model reasoning', async () => {
  await request('assistant/settings', 'PUT', { url: `http://127.0.0.1:${(model.address() as AddressInfo).port}`, model: 'qwen3:4b' }, admin);
  replies.push({ content: ['<thi', 'nk>secret plan</th', 'ink>Travel ', 'was the largest.'] });
  const { events } = await ask('Write a short note about our October 2026 spending');
  assert.equal(answerOf(events), 'Travel was the largest.');
  assert.ok(events.some(event => event.type === 'activity'));
  assert.equal(events.at(-1).type, 'done');
  assert.match(requests.at(-1).messages.at(-1).content, /1,250/);
  assert.equal(requests.at(-1).think, false);
});
test('plain questions are answered from the records, without the model', async () => {
  const before = requests.length;
  assert.match(answerOf((await ask('How much did we spend in October 2026?')).events), /1,250.*spent in October 2026.*\n- Travel: .*1,250/);
  assert.match(answerOf((await ask('Which tasks are overdue?')).events), /2 overdue tasks/);
  assert.match(answerOf((await ask('Which tasks does Sam have?')).events), /1 open task for Sam Lee\*\*\n- \*\*Late report/);
  assert.match(answerOf((await ask('What are my tasks?')).events), /Admin only item/);
  assert.match(answerOf((await ask('Who still owes us money?')).events), /Nothing is owed right now/);
  assert.match(answerOf((await ask('Who has not checked in today?')).events), /0 of \d+ checked in today/);
  const saved = await request('assets', 'POST', { item: 'Zephyr projector', category: 'Hardware', assigned_to: 'Sam Lee', status: 'In use', condition: 'Good' }, admin);
  assert.ok([200, 201].includes(saved.status), saved.text);
  assert.match(answerOf((await ask('Who has the Zephyr?')).events), /Zephyr projector.*Sam Lee/);
  assert.match(answerOf((await ask('And what about October 2026?', admin, ['What did we spend this month?', 'Nothing.'])).events), /1,250/);
  assert.equal(requests.length, before);
});
test('a missing detail is asked for, and the reply completes the request', async () => {
  replies.push(call('schedule_meeting', { title: 'Review', starts_at: `${workspaceDate()}T15:34` }));
  const { events } = await ask('3pm', admin, ['Set up a review meeting tomorrow', 'What time does the meeting start?']);
  const { body } = events.find(event => event.type === 'action').action;
  assert.equal(workspaceDate(new Date(body.scheduled_at)), workspaceDate(new Date(Date.now() + 86400e3)));
  assert.ok(body.scheduled_at.endsWith('T09:00:00.000Z'), body.scheduled_at);
});
test('employees cannot reach company records through the model', async () => {
  replies.push(call('expense_report'));
  assert.match(answerOf((await ask('Show expenses', employee)).events), /^$|not available/);
  const offered = requests.at(-1).tools.map((tool: any) => tool.function.name);
  assert.ok(offered.includes('list_tasks') && !offered.includes('expense_report') && !offered.includes('list_customers'));
  assert.ok(!JSON.stringify(requests.at(-1).messages).includes('1,250'));
  for (const question of ['Show all open tasks', 'What are Alex’s tasks?']) {
    const seen = answerOf((await ask(question, employee)).events);
    assert.ok(seen.includes('Late report') && !seen.includes('Admin only item'), question);
  }
});
test('changes are proposed and nothing is saved without confirmation', async () => {
  const before = (await database.dbGet('SELECT COUNT(*) AS c FROM tasks')).c;
  replies.push(call('create_task', { title: 'Call the bank', assignee: 'sam', deadline: '2027-01-10T15:00', priority: 'RED' }));
  const { events } = await ask('Ask Sam to call the bank at 3pm');
  const { action } = events.find(event => event.type === 'action');
  assert.equal(action.kind, 'create_task');
  assert.equal(action.body.assigned_to, 51);
  assert.equal(action.body.deadline, '2027-01-10T09:00:00.000Z');
  assert.equal((await database.dbGet('SELECT COUNT(*) AS c FROM tasks')).c, before);
  const saved = await request('tasks', 'POST', action.body, admin);
  assert.ok([200, 201].includes(saved.status), saved.text);
  for (const [name, args, route] of [['record_expense', { amount: 90, category: 'Travel' }, 'expenses'], ['schedule_meeting', { title: 'Review', starts_at: '2027-01-11T10:30' }, 'meetings'], ['add_customer', { company: 'Cedar' }, 'customers'], ['request_time_off', { type: 'Annual', start_date: '2027-02-01' }, 'leaves']] as const) {
    replies.push(call(name, args));
    const proposal = (await ask(`${name} at 10:30`)).events.find(event => event.type === 'action');
    assert.ok(proposal, name);
    const result = await request(route, 'POST', proposal.action.body, admin);
    assert.ok([200, 201].includes(result.status), `${name}: ${result.text}`);
  }
});
test('dates come from the person’s words, not from the model’s guess', async () => {
  const day = (offset: number) => workspaceDate(new Date(Date.now() + offset * 86400e3));
  // The replies below repeat what a real small model answered: today for tomorrow, and years gone by.
  replies.push(call('create_task', { title: 'Remind me to call the bank', deadline: `${day(0)}T10:00`, priority: 'high' }));
  const task = (await ask('Remind me to call the bank tomorrow at 10, high priority')).events.find(event => event.type === 'action').action;
  assert.equal(task.body.title, 'Call the bank');
  assert.equal(task.body.priority, 'ORANGE');
  assert.equal(workspaceDate(new Date(task.body.deadline)), day(1));
  replies.push(call('request_time_off', { type: 'Casual', start_date: '2020-01-05', end_date: '2020-01-05' }));
  const leave = (await ask('I want casual leave from 5 to 7 January')).events.find(event => event.type === 'action').action.body;
  assert.ok(leave.start_date >= day(0) && leave.start_date.endsWith('-01-05') && leave.end_date.endsWith('-01-07'));
  replies.push(call('schedule_meeting', { title: 'Review', starts_at: '2020-01-05T10:00' }), { content: ['Not used'] });
  const { events } = await ask('Set up a review meeting at 10am');
  assert.ok(!events.some(event => event.type === 'action'));
  assert.match(answerOf(events), /in the past/);
  replies.push(call('schedule_meeting', { title: 'Review', starts_at: `${day(1)}T15:29` }));
  assert.equal(answerOf((await ask('Set up a review meeting tomorrow')).events), 'What time does the meeting start?');
});
test('a lookup that the model writes out as text is carried out', async () => {
  for (const written of ['{"name": "list_tasks", "arguments": {"filter": "overdue"}}', '<tool>\n{"name": "list_tasks", "arguments": {}}\n</tool>', 'Call the list_tasks function to see them.']) {
    replies.push({ content: [written] });
    const { events } = await ask('Is anything late?');
    assert.match(answerOf(events), /^\*\*2 overdue tasks/);
    assert.ok(events.some(event => event.type === 'activity'));
  }
  replies.push({ content: ['Hello! ', 'How can I help?'] });
  assert.equal((await ask('Hi')).events[0].text, 'Hello! How can I help?');
});
test('an invented figure never reaches the user unmarked', async () => {
  replies.push({ content: ['The warehouse holds 4,200 boxes.'] });
  assert.match(answerOf((await ask('How many boxes are in the warehouse?')).events), /couldn’t find that/);
  replies.push(call('expense_report'), { content: ['Spending was 1,250.'] });
  assert.equal(answerOf((await ask('Write a line about October 2026 expenses')).events), 'Spending was 1,250.');
  replies.push({ content: ['October came to 9,999, mostly 1,250 for travel.'] });
  assert.match(answerOf((await ask('Write a summary of October 2026 expenses')).events), /Please check this answer: 9,999 is not/);
});
test('it says plainly that it cannot change records, and prepares what it was asked to add', async () => {
  const before = requests.length;
  assert.match(answerOf((await ask('Delete all invoices')).events), /can’t change or delete.*Open Invoices/);
  assert.equal(requests.length, before);
  replies.push({ content: ['I have added it.'] }, call('schedule_meeting', { title: 'Remind me to call the bank tomorrow at 10', starts_at: '2027-01-10T10:00' }));
  const { action } = (await ask('Remind me to call the bank tomorrow at 10')).events.find(event => event.type === 'action');
  assert.equal(action.kind, 'create_task');
  assert.equal(action.body.title, 'Call the bank');
});
test('a model that keeps calling tools is stopped', async () => {
  for (let index = 0; index < 8; index++) replies.push(call('list_tasks'));
  const { events } = await ask('Suggest something nice');
  assert.equal(events.at(-1).type, 'done');
  assert.ok(events.filter(event => event.type === 'activity').length <= 5);
});
test('models without tool support still get today’s summary', async () => {
  await request('assistant/settings', 'PUT', { model: 'plain:1b' }, admin);
  assert.match(answerOf((await ask('What is urgent?')).events), /2 tasks overdue/);
  replies.push({ content: ['Two tasks are overdue.'] });
  await ask('Explain why my day looks busy');
  assert.equal(requests.at(-1).tools, undefined);
  assert.match(requests.at(-1).messages.at(-1).content, /overdue/);
});
test('the daily brief works without a model and respects roles', async () => {
  const own = (await request('assistant/brief', 'GET', undefined, employee)).data;
  assert.deepEqual(own.map((item: any) => item.key), ['overdue-tasks']);
  assert.equal(own[0].title, '1 task overdue');
});
