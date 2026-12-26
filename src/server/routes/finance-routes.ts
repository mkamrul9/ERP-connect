import type { Application } from 'express';
import { currentUser, requireRole } from '../middleware/authentication.js';
import { workspaceDate, formatMoney } from '../../shared/workspace.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
export function registerFinanceRoutes(app: Application) {
  app.get('/api/expense-categories', requireRole('Admin'), async (_req, res) => {
    res.json(await dbAll(`SELECT * FROM expense_categories ORDER BY name`));
  });
  app.get('/api/expenses', requireRole('Admin'), async (req, res) => {
    const month = req.query.month as string || workspaceDate().slice(0, 7);
    res.json(await dbAll(`SELECT e.*, c.name AS category_name, c.color AS category_color, c.budget_limit, m.name AS member_name
         FROM expenses e
         LEFT JOIN expense_categories c ON e.category_id = c.id
         LEFT JOIN members m ON e.entered_by = m.id
         WHERE e.expense_date LIKE ? ORDER BY e.expense_date DESC`, [month + '%']));
  });
  app.get('/api/expenses/summary', requireRole('Admin'), async (req, res) => {
    const month = req.query.month as string || workspaceDate().slice(0, 7);
    res.json(await dbAll(`SELECT c.id, c.name, c.color, c.budget_limit, COALESCE(SUM(e.amount), 0) AS total
         FROM expense_categories c
         LEFT JOIN expenses e ON e.category_id = c.id AND e.expense_date LIKE ?
         GROUP BY c.id ORDER BY total DESC`, [month + '%']));
  });
  app.get('/api/expenses/daily-summary', requireRole('Admin'), async (req, res) => {
    const month = req.query.month as string || workspaceDate().slice(0, 7);
    const days = (await dbAll(`SELECT expense_date AS date, SUM(amount) AS total FROM expenses WHERE expense_date LIKE ? GROUP BY expense_date ORDER BY expense_date DESC`, [month + '%'])) as any[];
    const result = [];
    for (const day of days) {
      const heads = (await dbAll(`SELECT expense_head, SUM(amount) AS amt FROM expenses WHERE expense_date = ? AND expense_head != '' GROUP BY expense_head ORDER BY amt DESC LIMIT 3`, [day.date])) as any[];
      result.push({
        date: day.date,
        total: day.total,
        top_heads: heads.map((h: any) => h.expense_head)
      });
    }
    res.json(result);
  });
  app.post('/api/expenses', requireRole('Admin'), async (req, res) => {
    const {
      category_id,
      amount,
      description,
      entered_by,
      expense_date,
      company_name,
      expense_head,
      payment_method
    } = req.body;
    if (amount === undefined || amount === null || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({
      error: 'Enter an amount greater than zero.'
    });
    const date = expense_date || workspaceDate();
    const {
      lastID
    } = await dbRun(`INSERT INTO expenses(category_id, amount, description, entered_by, expense_date, company_name, expense_head, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [category_id || null, amount, description || '', entered_by || currentUser(req).id, date, company_name || '', expense_head || '', payment_method || 'Cash']);
    void emitWorkflowEvent('NEW_EXPENSE', {
      title: expense_head || description || 'Expense',
      person: currentUser(req).name,
      details: formatMoney(amount),
      link: '/accounts'
    });
    res.status(201).json(await dbGet(`SELECT e.*, c.name AS category_name FROM expenses e LEFT JOIN expense_categories c ON e.category_id = c.id WHERE e.id = ?`, [lastID]));
  });
  app.patch('/api/expenses/:id', requireRole('Admin'), async (req, res) => {
    const {
      amount,
      description,
      expense_date,
      company_name,
      expense_head,
      payment_method
    } = req.body;
    const parts: string[] = [];
    const values: any[] = [];
    if (amount !== undefined) {
      if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({
        error: 'Enter an amount greater than zero.'
      });
      parts.push('amount = ?');
      values.push(Number(amount));
    }
    if (description !== undefined) {
      parts.push('description = ?');
      values.push(description);
    }
    if (expense_date) {
      parts.push('expense_date = ?');
      values.push(expense_date);
    }
    if (company_name !== undefined) {
      parts.push('company_name = ?');
      values.push(company_name);
    }
    if (expense_head) {
      parts.push('expense_head = ?');
      values.push(expense_head);
    }
    if (payment_method) {
      parts.push('payment_method = ?');
      values.push(payment_method);
    }
    if (parts.length === 0) return res.status(400).json({
      error: 'No fields to update.'
    });
    values.push(req.params.id);
    await dbRun(`UPDATE expenses SET ${parts.join(', ')} WHERE id = ?`, values);
    res.json(await dbGet(`SELECT * FROM expenses WHERE id = ?`, [req.params.id]));
  });
  app.delete('/api/expenses/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM expenses WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
