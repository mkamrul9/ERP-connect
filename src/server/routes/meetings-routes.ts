import type { Application } from 'express';
import { formatDateTime } from '../../shared/workspace.js';
import { requireRole } from '../middleware/authentication.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { resolveMemberNotificationEmails, scheduleCustomReminders } from '../services/email-service.js';
import { notifyReminderConfigured } from '../services/notification-service.js';
export function registerMeetingsRoutes(app: Application) {
  app.get('/api/meetings', requireRole('Admin'), async (_req, res) => {
    res.json(await dbAll(`SELECT * FROM meetings ORDER BY scheduled_at ASC`));
  });
  app.post('/api/meetings', requireRole('Admin'), async (req, res) => {
    const {
      title,
      contact_name,
      scheduled_at,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (!title || !scheduled_at) return res.status(400).json({
      error: 'title and scheduled_at are required.'
    });
    const remDays = reminder_days != null && reminder_days !== '' ? Number(reminder_days) : null;
    const remHours = reminder_hours != null && reminder_hours !== '' ? Number(reminder_hours) : null;
    const remMins = reminder_minutes != null && reminder_minutes !== '' ? Number(reminder_minutes) : null;
    const hasReminder = remDays && remDays > 0 || remHours && remHours > 0 || remMins && remMins > 0;
    const shouldNotify = notify_email ? 1 : hasReminder ? 1 : 0;
    const legacyMins = remMins && remMins > 0 ? String(remMins) : '';
    const {
      lastID
    } = await dbRun(`INSERT INTO meetings(title, contact_name, scheduled_at, reminder_minutes_before, notify_email, reminder_days, reminder_hours, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [title, contact_name || '', scheduled_at, legacyMins, shouldNotify, remDays, remHours, remMins]);
    if (shouldNotify && hasReminder) {
      const emails = await resolveMemberNotificationEmails('Admin');
      scheduleCustomReminders({
        entityType: 'meeting',
        entityId: lastID,
        targetDateTime: scheduled_at,
        recipientEmails: emails,
        title: `Meeting: ${title}`,
        rows: [{
          label: 'Meeting',
          value: title
        }, {
          label: 'With',
          value: contact_name || '—'
        }, {
          label: 'Scheduled At',
          value: formatDateTime(scheduled_at)
        }],
        reminderDays: remDays,
        reminderHours: remHours,
        reminderMinutes: remMins
      }).catch(console.error);
      await notifyReminderConfigured({
        entityLabel: 'Meeting',
        title,
        link: '/meetings',
        remDays,
        remHours,
        remMins
      });
    }
    res.status(201).json(await dbGet(`SELECT * FROM meetings WHERE id = ?`, [lastID]));
  });
  app.patch('/api/meetings/:id', requireRole('Admin'), async (req, res) => {
    const {
      title,
      contact_name,
      scheduled_at,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    const current = (await dbGet(`SELECT * FROM meetings WHERE id = ?`, [req.params.id])) as any;
    if (!current) return res.status(404).json({
      error: 'Meeting not found.'
    });
    const nextDays = reminder_days !== undefined ? reminder_days === '' || reminder_days === null ? null : Number(reminder_days) : current.reminder_days ?? null;
    const nextHours = reminder_hours !== undefined ? reminder_hours === '' || reminder_hours === null ? null : Number(reminder_hours) : current.reminder_hours ?? null;
    const nextMins = reminder_minutes !== undefined ? reminder_minutes === '' || reminder_minutes === null ? null : Number(reminder_minutes) : current.reminder_minutes ?? null;
    const hasReminder = Number(nextDays) > 0 || Number(nextHours) > 0 || Number(nextMins) > 0;
    const nextNotify = notify_email !== undefined ? notify_email ? 1 : 0 : hasReminder ? 1 : current.notify_email || 0;
    const legacyMins = Number(nextMins) > 0 ? String(nextMins) : current.reminder_minutes_before || '';
    await dbRun(`UPDATE meetings SET
          title = COALESCE(?, title), contact_name = COALESCE(?, contact_name), scheduled_at = COALESCE(?, scheduled_at),
          reminder_minutes_before = ?, notify_email = ?,
          reminder_days = ?, reminder_hours = ?, reminder_minutes = ?
         WHERE id = ?`, [title || null, contact_name ?? null, scheduled_at || null, legacyMins, nextNotify, nextDays, nextHours, nextMins, req.params.id]);
    const updated = (await dbGet(`SELECT * FROM meetings WHERE id = ?`, [req.params.id])) as any;
    if (updated?.notify_email && hasReminder && updated.scheduled_at) {
      const emails = await resolveMemberNotificationEmails('Admin');
      scheduleCustomReminders({
        entityType: 'meeting',
        entityId: Number(req.params.id),
        targetDateTime: updated.scheduled_at,
        recipientEmails: emails,
        title: `Meeting: ${updated.title}`,
        rows: [{
          label: 'Meeting',
          value: updated.title
        }, {
          label: 'With',
          value: updated.contact_name || '—'
        }, {
          label: 'Scheduled At',
          value: formatDateTime(updated.scheduled_at)
        }],
        reminderDays: updated.reminder_days,
        reminderHours: updated.reminder_hours,
        reminderMinutes: updated.reminder_minutes
      }).catch(console.error);
    } else {
      dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?`, ['meeting', req.params.id, 'PENDING']).catch(() => {});
    }
    res.json(updated);
  });
  app.delete('/api/meetings/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM meetings WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
