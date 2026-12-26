import type { Application } from 'express';
import { requireRole } from '../middleware/authentication.js';
import { formatMoney, withWorkspaceOffset } from '../../shared/workspace.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { resolveMemberNotificationEmails, scheduleTenderReminders } from '../services/email-service.js';
import { notifyReminderConfigured } from '../services/notification-service.js';
const statuses = ['UPCOMING', 'IN_PROGRESS', 'SUBMITTED', 'WON', 'LOST'];
const announceWin = (tender: any) => void emitWorkflowEvent('TENDER_WON', {
  title: tender.title,
  person: tender.organization || '',
  details: formatMoney(tender.estimated_value),
  link: '/tenders'
});
export function registerTendersRoutes(app: Application) {
  app.get('/api/tenders', requireRole('Admin'), async (_req, res) => {
    res.json(await dbAll(`SELECT * FROM tenders ORDER BY submission_deadline ASC`));
  });
  app.post('/api/tenders', requireRole('Admin'), async (req, res) => {
    const {
      title,
      organization,
      tender_type,
      published_date,
      submission_deadline,
      estimated_value,
      status,
      documents_url,
      notes,
      assigned_to,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (!title || !submission_deadline) return res.status(400).json({
      error: 'title and submission_deadline are required.'
    });
    const remDays = reminder_days != null && reminder_days !== '' ? Number(reminder_days) : null;
    const remHours = reminder_hours != null && reminder_hours !== '' ? Number(reminder_hours) : null;
    const remMins = reminder_minutes != null && reminder_minutes !== '' ? Number(reminder_minutes) : null;
    const hasReminder = remDays && remDays > 0 || remHours && remHours > 0 || remMins && remMins > 0;
    const shouldNotify = notify_email ? 1 : hasReminder ? 1 : 0;
    const {
      lastID
    } = await dbRun(`INSERT INTO tenders(title, organization, tender_type, published_date, submission_deadline, estimated_value, status, documents_url, notes, assigned_to, notify_email, reminder_days, reminder_hours, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [title, organization || '', tender_type || 'PRIVATE', published_date || null, submission_deadline, estimated_value || 0, status || 'UPCOMING', documents_url || '', notes || '', assigned_to || null, shouldNotify, remDays, remHours, remMins]);
    if (shouldNotify && hasReminder) {
      const emails = await resolveMemberNotificationEmails(assigned_to || 'Admin');
      const closingDateTime = submission_deadline.includes('T') ? submission_deadline : withWorkspaceOffset(`${submission_deadline}T17:00`);
      scheduleTenderReminders({
        entityId: lastID,
        closingDateTime,
        recipientEmails: emails,
        title: `Tender Closing: ${title}`,
        rows: [{
          label: 'Tender',
          value: title
        }, {
          label: 'Organization',
          value: organization || '—'
        }, {
          label: 'Closing Date',
          value: submission_deadline
        }],
        reminderDays: remDays,
        reminderHours: remHours,
        reminderMinutes: remMins
      }).catch(console.error);
      await notifyReminderConfigured({
        entityLabel: 'Tender',
        title,
        link: '/tenders',
        remDays,
        remHours,
        remMins
      });
    }
    res.status(201).json(await dbGet(`SELECT * FROM tenders WHERE id = ?`, [lastID]));
  });
  app.patch('/api/tenders/:id/status', requireRole('Admin'), async (req, res) => {
    const {
      status
    } = req.body;
    if (!statuses.includes(status)) return res.status(400).json({
      error: 'Choose a valid status.'
    });
    const before = await dbGet(`SELECT status FROM tenders WHERE id = ?`, [req.params.id]);
    if (!before) return res.status(404).json({
      error: 'Tender not found.'
    });
    await dbRun(`UPDATE tenders SET status = ? WHERE id = ?`, [status, req.params.id]);
    const tender = await dbGet(`SELECT * FROM tenders WHERE id = ?`, [req.params.id]);
    if (status === 'WON' && before.status !== 'WON') announceWin(tender);
    res.json(tender);
  });
  app.patch('/api/tenders/:id', requireRole('Admin'), async (req, res) => {
    const {
      title,
      organization,
      tender_type,
      published_date,
      submission_deadline,
      estimated_value,
      documents_url,
      notes,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes,
      status
    } = req.body;
    const current = (await dbGet(`SELECT * FROM tenders WHERE id = ?`, [req.params.id])) as any;
    if (!current) return res.status(404).json({
      error: 'Tender not found.'
    });
    const nextDays = reminder_days !== undefined ? reminder_days === '' || reminder_days === null ? null : Number(reminder_days) : current.reminder_days ?? null;
    const nextHours = reminder_hours !== undefined ? reminder_hours === '' || reminder_hours === null ? null : Number(reminder_hours) : current.reminder_hours ?? null;
    const nextMins = reminder_minutes !== undefined ? reminder_minutes === '' || reminder_minutes === null ? null : Number(reminder_minutes) : current.reminder_minutes ?? null;
    const hasReminder = Number(nextDays) > 0 || Number(nextHours) > 0 || Number(nextMins) > 0;
    const nextNotify = notify_email !== undefined ? notify_email ? 1 : 0 : hasReminder ? 1 : current.notify_email || 0;
    await dbRun(`UPDATE tenders SET
          title = COALESCE(?, title), organization = COALESCE(?, organization), tender_type = COALESCE(?, tender_type),
          published_date = ?, submission_deadline = COALESCE(?, submission_deadline),
          estimated_value = COALESCE(?, estimated_value), documents_url = COALESCE(?, documents_url),
          notes = COALESCE(?, notes), notify_email = ?, status = COALESCE(?, status),
          reminder_days = ?, reminder_hours = ?, reminder_minutes = ?
         WHERE id = ?`, [title || null, organization || null, tender_type || null, published_date !== undefined ? published_date || null : current.published_date, submission_deadline || null, estimated_value ?? null, documents_url || null, notes || null, nextNotify, status || null, nextDays, nextHours, nextMins, req.params.id]);
    const updatedTender = (await dbGet(`SELECT * FROM tenders WHERE id = ?`, [req.params.id])) as any;
    if (updatedTender?.notify_email && hasReminder && updatedTender.submission_deadline) {
      const emails = await resolveMemberNotificationEmails(updatedTender.assigned_to || 'Admin');
      const closingDateTime = updatedTender.submission_deadline.includes('T') ? updatedTender.submission_deadline : withWorkspaceOffset(`${updatedTender.submission_deadline}T17:00`);
      scheduleTenderReminders({
        entityId: Number(req.params.id),
        closingDateTime,
        recipientEmails: emails,
        title: `Tender Closing: ${updatedTender.title}`,
        rows: [{
          label: 'Tender',
          value: updatedTender.title
        }, {
          label: 'Organization',
          value: updatedTender.organization || '—'
        }, {
          label: 'Closing Date',
          value: updatedTender.submission_deadline
        }],
        reminderDays: updatedTender.reminder_days,
        reminderHours: updatedTender.reminder_hours,
        reminderMinutes: updatedTender.reminder_minutes
      }).catch(console.error);
    } else {
      dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?`, ['tender', req.params.id, 'PENDING']).catch(() => {});
    }
    if (updatedTender?.status === 'WON' && current.status !== 'WON') announceWin(updatedTender);
    res.json(updatedTender);
  });
  app.delete('/api/tenders/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM tenders WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
