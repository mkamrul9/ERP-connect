import type { Application } from 'express';
import { requireRole } from '../middleware/authentication.js';
import { withWorkspaceOffset } from '../../shared/workspace.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { resolveMemberNotificationEmails, scheduleCustomReminders } from '../services/email-service.js';
import { notifyReminderConfigured } from '../services/notification-service.js';
export function registerCredentialsRoutes(app: Application) {
  app.get('/api/credentials', requireRole('Admin'), async (_req, res) => {
    res.json(await dbAll(`SELECT * FROM credentials ORDER BY created_at DESC`));
  });
  app.post('/api/credentials', requireRole('Admin'), async (req, res) => {
    const {
      name,
      cred_type,
      url,
      username,
      cost,
      expiry_date,
      last_changed_date,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (!name) return res.status(400).json({
      error: 'Name is required.'
    });
    const remDays = reminder_days != null && reminder_days !== '' ? Number(reminder_days) : null;
    const remHours = reminder_hours != null && reminder_hours !== '' ? Number(reminder_hours) : null;
    const remMins = reminder_minutes != null && reminder_minutes !== '' ? Number(reminder_minutes) : null;
    const hasReminder = remDays && remDays > 0 || remHours && remHours > 0 || remMins && remMins > 0;
    const shouldNotify = notify_email ? 1 : hasReminder ? 1 : 0;
    const legacyDays = remDays && remDays > 0 ? String(remDays) : '';
    const {
      lastID
    } = await dbRun(`INSERT INTO credentials(name, cred_type, url, username, cost, expiry_date, last_changed_date, reminder_days_before, notify_email, reminder_days, reminder_hours, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [name, cred_type || 'OTHER', url || '', username || '', cost || 0, expiry_date || null, last_changed_date || null, legacyDays, shouldNotify, remDays, remHours, remMins]);
    if (shouldNotify && hasReminder && expiry_date) {
      const adminEmails = await resolveMemberNotificationEmails('Admin');
      scheduleCustomReminders({
        entityType: 'credential',
        entityId: lastID,
        targetDateTime: withWorkspaceOffset(`${expiry_date}T09:00`),
        recipientEmails: adminEmails,
        title: `Credential Expiry: ${name}`,
        rows: [{
          label: 'Activity',
          value: name
        }, {
          label: 'User',
          value: username || '—'
        }, {
          label: 'Expiry Date',
          value: expiry_date
        }, {
          label: 'URL',
          value: url || '—'
        }],
        reminderDays: remDays,
        reminderHours: remHours,
        reminderMinutes: remMins
      }).catch(console.error);
      await notifyReminderConfigured({
        entityLabel: 'Credential',
        title: name,
        link: '/credentials',
        remDays,
        remHours,
        remMins
      });
    }
    res.status(201).json(await dbGet(`SELECT * FROM credentials WHERE id = ?`, [lastID]));
  });
  app.patch('/api/credentials/:id', requireRole('Admin'), async (req, res) => {
    const {
      name,
      cred_type,
      url,
      username,
      cost,
      expiry_date,
      last_changed_date,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    const current = (await dbGet(`SELECT * FROM credentials WHERE id = ?`, [req.params.id])) as any;
    if (!current) return res.status(404).json({
      error: 'Credential not found.'
    });
    const nextDays = reminder_days !== undefined ? reminder_days === '' || reminder_days === null ? null : Number(reminder_days) : current.reminder_days ?? null;
    const nextHours = reminder_hours !== undefined ? reminder_hours === '' || reminder_hours === null ? null : Number(reminder_hours) : current.reminder_hours ?? null;
    const nextMins = reminder_minutes !== undefined ? reminder_minutes === '' || reminder_minutes === null ? null : Number(reminder_minutes) : current.reminder_minutes ?? null;
    const hasReminder = Number(nextDays) > 0 || Number(nextHours) > 0 || Number(nextMins) > 0;
    const nextNotify = notify_email !== undefined ? notify_email ? 1 : 0 : hasReminder ? 1 : current.notify_email || 0;
    const legacyDays = Number(nextDays) > 0 ? String(nextDays) : current.reminder_days_before || '';
    await dbRun(`UPDATE credentials SET
          name = COALESCE(?, name), cred_type = COALESCE(?, cred_type), url = COALESCE(?, url),
          username = COALESCE(?, username), cost = COALESCE(?, cost),
          expiry_date = ?, last_changed_date = ?,
          reminder_days_before = ?, notify_email = ?,
          reminder_days = ?, reminder_hours = ?, reminder_minutes = ?
         WHERE id = ?`, [name || null, cred_type || null, url ?? null, username ?? null, cost ?? null, expiry_date !== undefined ? expiry_date || null : current.expiry_date, last_changed_date !== undefined ? last_changed_date || null : current.last_changed_date, legacyDays, nextNotify, nextDays, nextHours, nextMins, req.params.id]);
    const updated = (await dbGet(`SELECT * FROM credentials WHERE id = ?`, [req.params.id])) as any;
    if (updated?.notify_email && hasReminder && updated.expiry_date) {
      const adminEmails = await resolveMemberNotificationEmails('Admin');
      scheduleCustomReminders({
        entityType: 'credential',
        entityId: Number(req.params.id),
        targetDateTime: withWorkspaceOffset(`${updated.expiry_date}T09:00`),
        recipientEmails: adminEmails,
        title: `Credential Expiry: ${updated.name}`,
        rows: [{
          label: 'Activity',
          value: updated.name
        }, {
          label: 'User',
          value: updated.username || '—'
        }, {
          label: 'Expiry Date',
          value: updated.expiry_date
        }, {
          label: 'URL',
          value: updated.url || '—'
        }],
        reminderDays: updated.reminder_days,
        reminderHours: updated.reminder_hours,
        reminderMinutes: updated.reminder_minutes
      }).catch(console.error);
    } else {
      dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?`, ['credential', req.params.id, 'PENDING']).catch(() => {});
    }
    res.json(updated);
  });
  app.delete('/api/credentials/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM credentials WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
