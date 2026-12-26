import type { Application } from 'express';
import { requireRole } from '../middleware/authentication.js';
import { dbAll } from '../database/database.js';
import { getWorkspaceProfile, saveWorkspaceProfile } from '../services/workspace-settings.js';
import { isValidCurrency, isValidTimeZone, workspaceDate } from '../../shared/workspace.js';
import { emailPattern } from '../lib/validation.js';
const exported = ['members', 'tasks', 'attendance', 'leave_requests', 'expense_categories', 'expenses', 'customers', 'invoices', 'invoice_payments', 'tenders', 'meetings', 'assets', 'credentials', 'automations'];
export function registerWorkspaceRoutes(app: Application) {
  app.get('/api/workspace', async (_req, res) => {
    res.json(await getWorkspaceProfile());
  });
  app.put('/api/workspace', requireRole('Admin'), async (req, res) => {
    const body = req.body || {};
    if (body.company_name !== undefined && !String(body.company_name).trim()) return void res.status(400).json({ error: 'Enter your company name.' });
    if (body.currency !== undefined && !isValidCurrency(body.currency)) return void res.status(400).json({ error: 'Choose a currency.' });
    if (body.timezone !== undefined && !isValidTimeZone(body.timezone)) return void res.status(400).json({ error: 'Choose a valid time zone.' });
    if (body.company_email && !emailPattern.test(body.company_email)) return void res.status(400).json({ error: 'Enter a valid company email.' });
    if (body.default_tax_rate !== undefined && !(Number(body.default_tax_rate) >= 0 && Number(body.default_tax_rate) <= 100)) return void res.status(400).json({ error: 'The tax rate must be between 0 and 100.' });
    if (Object.values(body).some(value => String(value ?? '').length > 1000)) return void res.status(400).json({ error: 'One of these fields is too long.' });
    res.json(await saveWorkspaceProfile(body));
  });
  app.get('/api/workspace/export', requireRole('Admin'), async (_req, res) => {
    const data: Record<string, unknown> = { exported_at: new Date().toISOString(), workspace: await getWorkspaceProfile() };
    for (const table of exported) data[table] = (await dbAll(`SELECT * FROM ${table}`)).map(({ password_hash, ...row }) => row);
    res.setHeader('Content-Disposition', `attachment; filename="erp-connect-backup-${workspaceDate()}.json"`);
    res.json(data);
  });
}
