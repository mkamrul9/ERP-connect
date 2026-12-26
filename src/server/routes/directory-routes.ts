import type { Express } from 'express';
import type { RequestHandler } from 'express';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
import { formatMoney } from '../../shared/workspace.js';
const modules = [{
  path: 'customers',
  table: 'customers',
  fields: ['company', 'contact', 'email', 'phone', 'status', 'value'],
  required: ['company'],
  statuses: ['Lead', 'Negotiation', 'Active', 'Lost']
}, {
  path: 'assets',
  table: 'assets',
  fields: ['item', 'category', 'assigned_to', 'status', 'condition'],
  required: ['item', 'category'],
  statuses: ['In use', 'Available', 'In repair', 'Retired']
}];
export function registerRecordRoutes(app: Express, admin: RequestHandler) {
  for (const config of modules) {
    app.get(`/api/${config.path}`, admin, async (_req, res) => {
      res.json(await dbAll(`SELECT * FROM ${config.table} WHERE archived = 0 ORDER BY created_at DESC, id DESC`));
    });
    const save: RequestHandler = async (req, res) => {
      const values = config.fields.map(field => field === 'value' ? Number(req.body[field] || 0) : String(req.body[field] ?? '').trim());
      if (config.required.some(field => !String(req.body[field] ?? '').trim())) return void res.status(400).json({
        error: 'Please complete all required fields.'
      });
      if (values.some(value => typeof value === 'string' && value.length > 500)) return void res.status(400).json({
        error: 'Fields must be 500 characters or fewer.'
      });
      if (!config.statuses.includes(req.body.status)) return void res.status(400).json({
        error: 'Choose a valid status.'
      });
      if (config.path === 'customers' && (!Number.isFinite(Number(req.body.value || 0)) || Number(req.body.value || 0) < 0)) return void res.status(400).json({
        error: 'Customer value must be a positive number or zero.'
      });
      if (config.path === 'customers' && req.body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email)) return void res.status(400).json({
        error: 'Enter a valid contact email.'
      });
      if (req.params.id) {
        const existing = await dbGet(`SELECT id FROM ${config.table} WHERE id = ? AND archived = 0`, [req.params.id]);
        if (!existing) return void res.status(404).json({
          error: 'Record no longer exists.'
        });
        await dbRun(`UPDATE ${config.table} SET ${config.fields.map(field => `${field} = ?`).join(', ')} WHERE id = ?`, [...values, req.params.id]);
        res.json(await dbGet(`SELECT * FROM ${config.table} WHERE id = ?`, [req.params.id]));
      } else {
        const {
          lastID
        } = await dbRun(`INSERT INTO ${config.table} (${config.fields.join(', ')}) VALUES (${values.map(() => '?').join(', ')})`, values);
        if (config.path === 'customers') void emitWorkflowEvent('CUSTOMER_ADDED', {
          title: String(req.body.company).trim(),
          person: String(req.body.contact || ''),
          details: formatMoney(req.body.value),
          link: '/crm'
        });
        res.status(201).json(await dbGet(`SELECT * FROM ${config.table} WHERE id = ?`, [lastID]));
      }
    };
    app.post(`/api/${config.path}`, admin, save);
    app.patch(`/api/${config.path}/:id`, admin, save);
    app.delete(`/api/${config.path}/:id`, admin, async (req, res) => {
      const existing = await dbGet(`SELECT id FROM ${config.table} WHERE id = ? AND archived = 0`, [req.params.id]);
      if (!existing) return void res.status(404).json({
        error: 'Record no longer exists.'
      });
      await dbRun(`UPDATE ${config.table} SET archived = 1 WHERE id = ?`, [req.params.id]);
      res.json({
        ok: true
      });
    });
    app.post(`/api/${config.path}/:id/restore`, admin, async (req, res) => {
      const existing = await dbGet(`SELECT id FROM ${config.table} WHERE id = ?`, [req.params.id]);
      if (!existing) return void res.status(404).json({
        error: 'Record no longer exists.'
      });
      await dbRun(`UPDATE ${config.table} SET archived = 0 WHERE id = ?`, [req.params.id]);
      res.json({
        ok: true
      });
    });
  }
}
