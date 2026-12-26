import type { Application } from 'express';
import { requireRole } from '../middleware/authentication.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { workflowActions, workflowTriggers } from '../../shared/workflows.js';
export function registerWorkflowsRoutes(app: Application) {
  const admin = requireRole('Admin');
  app.get('/api/automations', admin, async (_req, res) => {
    res.json(await dbAll('SELECT * FROM automations ORDER BY created_at DESC, id DESC'));
  });
  app.get('/api/automations/activity', admin, async (_req, res) => {
    res.json(await dbAll('SELECT l.id, l.triggered_at, l.status, l.details, a.name AS rule_name FROM automation_logs l LEFT JOIN automations a ON l.automation_id = a.id ORDER BY l.id DESC LIMIT 30'));
  });
  app.post('/api/automations', admin, async (req, res) => {
    const { name, trigger_event, action_type, action_payload, is_active } = req.body;
    if (!String(name || '').trim()) return void res.status(400).json({ error: 'Name this rule.' });
    if (!(trigger_event in workflowTriggers) || !(action_type in workflowActions)) return void res.status(400).json({ error: 'Choose what starts the rule and what it does.' });
    const { lastID } = await dbRun('INSERT INTO automations (name, trigger_event, action_type, action_payload, is_active) VALUES (?, ?, ?, ?, ?)', [String(name).trim().slice(0, 150), trigger_event, action_type, String(action_payload || '').slice(0, 500), is_active ? 1 : 0]);
    res.status(201).json(await dbGet('SELECT * FROM automations WHERE id = ?', [lastID]));
  });
  app.patch('/api/automations/:id', admin, async (req, res) => {
    const existing = await dbGet('SELECT * FROM automations WHERE id = ?', [req.params.id]);
    if (!existing) return void res.status(404).json({ error: 'This rule no longer exists.' });
    const next = { ...existing, ...req.body };
    if (!String(next.name || '').trim()) return void res.status(400).json({ error: 'Name this rule.' });
    if (!(next.trigger_event in workflowTriggers) || !(next.action_type in workflowActions)) return void res.status(400).json({ error: 'Edit this rule and choose a supported trigger and action.' });
    await dbRun('UPDATE automations SET name = ?, trigger_event = ?, action_type = ?, action_payload = ?, is_active = ? WHERE id = ?', [String(next.name).trim().slice(0, 150), next.trigger_event, next.action_type, String(next.action_payload || '').slice(0, 500), next.is_active ? 1 : 0, req.params.id]);
    res.json(await dbGet('SELECT * FROM automations WHERE id = ?', [req.params.id]));
  });
  app.delete('/api/automations/:id', admin, async (req, res) => {
    await dbRun('DELETE FROM automation_logs WHERE automation_id = ?', [req.params.id]);
    await dbRun('DELETE FROM automations WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  });
}
