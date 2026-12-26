import type { Application } from 'express';
import type { SearchResult } from '../../shared/search.types.js';
import { dbAll } from '../database/database.js';
export function registerSearchRoutes(app: Application) {
  app.get('/api/search', async (req, res) => {
    const query = String(req.query.q || '').trim().slice(0, 100);
    if (query.length < 2) return void res.json([]);
    const user = (req as any).user;
    const pattern = `%${query}%`;
    const tasks = await dbAll(`SELECT id, title, task_date FROM tasks WHERE (is_archived = 0 OR is_archived IS NULL) AND LOWER(title) LIKE LOWER(?)${user.role === 'Admin' ? '' : ' AND assigned_to = ?'} ORDER BY created_at DESC LIMIT 5`, user.role === 'Admin' ? [pattern] : [pattern, user.id]);
    const results: SearchResult[] = tasks.map(row => ({
      id: `task-${row.id}`,
      title: row.title,
      module: 'Task',
      href: `/dashboard?date=${encodeURIComponent(row.task_date)}&record=${row.id}`
    }));
    if (user.role === 'Admin') {
      const sources = [{
        table: 'customers',
        title: 'company',
        module: 'Customer',
        route: '/crm',
        active: ' AND archived = 0'
      }, {
        table: 'assets',
        title: 'item',
        module: 'Asset',
        route: '/inventory',
        active: ' AND archived = 0'
      }, {
        table: 'invoices',
        title: 'customer_name',
        module: 'Invoice',
        route: '/invoices',
        active: ''
      }, {
        table: 'tenders',
        title: 'title',
        module: 'Tender',
        route: '/tenders',
        active: ''
      }, {
        table: 'meetings',
        title: 'title',
        module: 'Meeting',
        route: '/meetings',
        active: ''
      }, {
        table: 'expenses',
        title: 'expense_head',
        module: 'Expense',
        route: '/accounts',
        active: ''
      }, {
        table: 'credentials',
        title: 'name',
        module: 'Access details',
        route: '/credentials',
        active: ''
      }];
      for (const source of sources) {
        const rows = await dbAll(`SELECT id, ${source.title} AS title${source.table === 'expenses' ? ', expense_date' : ''} FROM ${source.table} WHERE LOWER(${source.title}) LIKE LOWER(?)${source.active} ORDER BY created_at DESC LIMIT 3`, [pattern]);
        results.push(...rows.map(row => ({
          id: `${source.table}-${row.id}`,
          title: row.title,
          module: source.module,
          href: `${source.route}?record=${row.id}${row.expense_date ? `&month=${encodeURIComponent(String(row.expense_date).slice(0, 7))}` : ''}`
        })));
      }
    }
    res.json(results.slice(0, 20));
  });
}
