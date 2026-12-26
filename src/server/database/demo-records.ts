import { dbAll, dbGet, dbRun } from './database.js';
import { invoiceTotals } from '../../shared/invoices.js';
import { workspaceDate } from '../../shared/workspace.js';

/** Fills an empty workspace with a small, believable company. Everything here is fictional. */
export async function seedDemoRecords() {
  const members = await dbAll('SELECT id, role FROM members ORDER BY id');
  if (!members.length) return;
  const admin = members.find(member => member.role === 'Admin')?.id ?? members[0].id;
  const team = members.filter(member => member.role !== 'Admin').map(member => member.id);
  const person = (index: number) => team.length ? team[index % team.length] : admin;
  const day = (offset: number) => workspaceDate(new Date(Date.now() + offset * 86400000));
  const at = (offset: number, hour: number, minute = 0) => {
    const date = new Date(Date.now() + offset * 86400000);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };
  const insert = async (table: string, record: Record<string, unknown>) => (await dbRun(`INSERT INTO ${table} (${Object.keys(record).join(', ')}) VALUES (${Object.keys(record).map(() => '?').join(', ')})`, Object.values(record))).lastID;
  const tasks: [string, number, number, string, string, string][] = [['Send revised proposal to Meridian Textiles', 0, 0, 'RED', 'WIP', 'MAIL'], ['Collect signed contract from Harbor Logistics', 1, -1, 'RED', 'PENDING', 'DOC_SHARE'], ['Prepare monthly VAT documents', 2, 2, 'ORANGE', 'PENDING', 'PAYMENT'], ['Call Northwind about delivery schedule', 0, 0, 'ORANGE', 'PENDING', 'CALL'], ['Renew office internet agreement', 1, 5, 'GREEN', 'PENDING', 'REMINDER'], ['Interview candidates for sales role', 2, 3, 'ORANGE', 'WIP', 'MEETING'], ['Update price list for next quarter', 0, 4, 'GREEN', 'PENDING', 'STUDY'], ['Confirm warehouse stock count', 1, 0, 'GREEN', 'DONE', 'CASE'], ['Reply to website inquiries', 2, 0, 'ORANGE', 'DONE', 'MAIL']];
  for (const [title, who, due, priority, status, action_type] of tasks) await insert('tasks', { title, description: '', assigned_to: person(who), deadline: at(due, 17), task_date: day(Math.min(due, 0)), priority, status, action_type });
  const categories = await dbAll('SELECT id, name FROM expense_categories');
  const spending: [string, string, number, string, string][] = [['Office rent', 'Head office', 65000, 'Bank', 'Miscellaneous'], ['Internet', 'Head office', 4500, 'Bank', 'Utilities'], ['Travel', 'Sales', 12800, 'Card', 'Travel'], ['Office supplies', 'Head office', 3650, 'Cash', 'Office Supplies'], ['Online ads', 'Sales', 22000, 'Card', 'Marketing'], ['Software', 'Operations', 9800, 'Card', 'IT & Software'], ['Electricity', 'Head office', 7400, 'Bank', 'Utilities'], ['Courier', 'Operations', 2150, 'Cash', 'Miscellaneous'], ['Client lunch', 'Sales', 3900, 'Cash', 'Travel'], ['Printer repair', 'Operations', 2800, 'Cash', 'IT & Software']];
  for (let month = 0; month < 6; month++) for (const [index, [expense_head, company_name, amount, payment_method, category]] of spending.entries()) {
    const offset = -(month * 30 + index * 2 + 1);
    await insert('expenses', { expense_head, company_name, amount: Math.round(amount * (1 + (index + month) % 4 * 0.06)), payment_method, category_id: categories.find(item => item.name === category)?.id ?? null, description: '', entered_by: admin, expense_date: day(offset) });
  }
  const customers: [string, string, string, string, number][] = [['Meridian Textiles', 'Farah Rahman', 'farah@meridian.example', 'Active', 480000], ['Harbor Logistics', 'Daniel Osei', 'daniel@harbor.example', 'Active', 310000], ['Northwind Foods', 'Priya Nair', 'priya@northwind.example', 'Negotiation', 225000], ['Cedar Interiors', 'Tom Becker', 'tom@cedar.example', 'Lead', 90000], ['Bluegate Clinic', 'Amina Yusuf', 'amina@bluegate.example', 'Lead', 150000], ['Summit Printers', 'Leo Park', 'leo@summit.example', 'Lost', 60000]];
  const ids: number[] = [];
  for (const [company, contact, email, status, value] of customers) ids.push(await insert('customers', { company, contact, email, phone: '', status, value }));
  const documents: [string, number, number, number, string, { description: string; quantity: number; unit_price: number }[], number][] = [['INVOICE', 0, -48, -18, 'PAID', [{ description: 'Uniform supply, batch 1', quantity: 120, unit_price: 950 }], 1], ['INVOICE', 1, -40, -10, 'SENT', [{ description: 'Warehouse consulting', quantity: 5, unit_price: 12500 }], 0.4], ['INVOICE', 0, -12, 18, 'SENT', [{ description: 'Uniform supply, batch 2', quantity: 90, unit_price: 980 }, { description: 'Delivery', quantity: 1, unit_price: 3500 }], 0], ['INVOICE', 2, -2, 28, 'DRAFT', [{ description: 'Packaging design', quantity: 1, unit_price: 45000 }], 0], ['QUOTE', 4, -5, 25, 'SENT', [{ description: 'Reception furniture', quantity: 6, unit_price: 14500 }], 0]];
  const counters: Record<string, number> = {};
  for (const [kind, customer, issued, due, status, items, paidShare] of documents) {
    const seq = counters[kind] = (counters[kind] || 0) + 1;
    const totals = invoiceTotals(items, 0, 5);
    const paid = Math.round(totals.total * paidShare * 100) / 100;
    const id = await insert('invoices', { kind, seq, number: `${kind === 'QUOTE' ? 'QUO' : 'INV'}-${String(seq).padStart(4, '0')}`, customer_id: ids[customer], customer_name: customers[customer]![0], customer_email: customers[customer]![2], issue_date: day(issued), due_date: day(due), status, items: JSON.stringify(items), ...totals, tax_rate: 5, amount_paid: paid, notes: '', created_by: admin });
    if (paid) await insert('invoice_payments', { invoice_id: id, amount: paid, method: 'Bank transfer', paid_on: day(issued + 14), created_by: admin });
  }
  const assets: [string, string, string, string, string][] = [['ThinkPad T14', 'Laptop', 'Demo Employee', 'In use', 'Good'], ['MacBook Air 13', 'Laptop', 'John Smith', 'In use', 'Excellent'], ['Dell 27" monitor', 'Monitor', '', 'Available', 'New'], ['Office printer', 'Other', 'Front desk', 'In repair', 'Fair'], ['Accounting licence', 'Software', 'Finance', 'In use', 'Good']];
  for (const [item, category, assigned_to, status, condition] of assets) await insert('assets', { item, category, assigned_to, status, condition });
  for (const [title, contact_name, offset, hour] of [['Quarterly review', 'Farah Rahman', 0, 22], ['Contract discussion', 'Priya Nair', 1, 11], ['Site visit', 'Daniel Osei', 3, 15]] as const) await insert('meetings', { title, contact_name, scheduled_at: at(offset, hour) });
  for (const [title, organization, deadline, status, estimated_value] of [['Office furniture supply', 'City Council', 5, 'IN_PROGRESS', 850000], ['Network equipment', 'Regional Hospital', 16, 'UPCOMING', 1250000], ['Printing services', 'State University', -12, 'SUBMITTED', 420000], ['Vehicle maintenance', 'Transport Authority', -40, 'WON', 640000]] as const) await insert('tenders', { title, organization, tender_type: 'GOVT', submission_deadline: day(deadline), status, estimated_value, documents_url: '', notes: '' });
  for (const [name, cred_type, cost, expiry] of [['Company domain', 'DOMAIN', 1800, 9], ['Cloud hosting', 'HOSTING', 12000, 34], ['Design software', 'LICENSE', 26000, 120]] as const) await insert('credentials', { name, cred_type, cost, expiry_date: day(expiry), url: '', username: '' });
  await insert('leave_requests', { member_id: person(0), leave_type: 'Annual', start_date: day(8), end_date: day(10), reason: 'Family event', status: 'PENDING' });
  await insert('leave_requests', { member_id: person(1), leave_type: 'Sick', start_date: day(-6), end_date: day(-6), reason: '', status: 'APPROVED' });
  for (let offset = -9; offset <= 0; offset++) for (const [index, id] of members.map(member => member.id).entries()) {
    if (offset === 0 && index > 2) continue;
    // Nobody can have arrived later than now.
    const arrival = at(offset, 9, index * 7);
    if (arrival > new Date().toISOString()) continue;
    await insert('attendance', { member_id: id, action_type: 'IN', timestamp: arrival });
    if (offset < 0) await insert('attendance', { member_id: id, action_type: 'OUT', timestamp: at(offset, 18, index * 5) });
  }
  if (!(await dbGet('SELECT id FROM automations LIMIT 1'))) await insert('automations', { name: 'Follow up on won tenders', trigger_event: 'TENDER_WON', action_type: 'CREATE_TASK', action_payload: 'Start the contract for {title}', is_active: 1 });
}
