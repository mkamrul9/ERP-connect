import type { Application } from 'express';
import { currentUser } from '../middleware/authentication.js';
import { dbAll, dbRun, isPostgres } from '../database/database.js';

/** Notifications always belong to the signed-in member; a requested id is ignored. */
export function registerNotificationsRoutes(app: Application) {
  const flag = (value: boolean) => isPostgres() ? String(value) : value ? '1' : '0';
  app.get('/api/notifications', async (req, res) => {
    res.json(await dbAll(`SELECT * FROM notifications WHERE member_id = ? AND (is_read = ${flag(false)} OR is_read IS NULL) ORDER BY created_at DESC LIMIT 50`, [currentUser(req).id]));
  });
  app.patch('/api/notifications/read-all', async (req, res) => {
    await dbRun(`UPDATE notifications SET is_read = ${flag(true)} WHERE member_id = ?`, [currentUser(req).id]);
    res.json({ ok: true });
  });
  app.patch('/api/notifications/:id/read', async (req, res) => {
    await dbRun(`UPDATE notifications SET is_read = ${flag(true)} WHERE id = ? AND member_id = ?`, [Number(req.params.id), currentUser(req).id]);
    res.json({ ok: true });
  });
}
