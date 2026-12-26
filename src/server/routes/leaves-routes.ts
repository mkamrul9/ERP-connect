import type { Application } from 'express';
import { currentUser, isAdmin, requireRole } from '../middleware/authentication.js';
import { withWorkspaceOffset } from '../../shared/workspace.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { sendBrevoEmail, resolveMemberNotificationEmails, schedule24And15HourReminders, scheduleCustomReminders, buildNotificationHtml } from '../services/email-service.js';
import { notifyMember, notifyAdmins, notifyReminderConfigured } from '../services/notification-service.js';
export function registerLeavesRoutes(app: Application) {
  app.get('/api/leaves', async (req, res) => {
    const memberId = isAdmin(req) ? req.query.member_id as string : String(currentUser(req).id);
    if (memberId) {
      return res.json(await dbAll(`SELECT l.*, m.name AS member_name, m.avatar_color FROM leave_requests l JOIN members m ON l.member_id = m.id WHERE l.member_id = ? ORDER BY l.created_at DESC`, [memberId]));
    }
    res.json(await dbAll(`SELECT l.*, m.name AS member_name, m.avatar_color FROM leave_requests l JOIN members m ON l.member_id = m.id ORDER BY l.created_at DESC`));
  });
  app.get('/api/leaves/monthly', async (req, res) => {
    const month = String(req.query.month || '');
    const member_id = isAdmin(req) ? String(req.query.member_id || '') : String(currentUser(req).id);
    if (!member_id || !month) return res.status(400).json({
      error: 'member_id and month (YYYY-MM) are required.'
    });
    res.json(await dbAll(`SELECT * FROM leave_requests
         WHERE member_id = ? AND (start_date LIKE ? OR end_date LIKE ? OR (start_date <= ? AND end_date >= ?))
         ORDER BY start_date ASC`, [member_id, month + '%', month + '%', month + '-01', month + '-31']));
  });
  app.post('/api/leaves', async (req, res) => {
    const member_id = isAdmin(req) ? req.body.member_id || currentUser(req).id : currentUser(req).id;
    const {
      leave_type,
      start_date,
      end_date,
      reason,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (!member_id || !leave_type || !start_date || !end_date) {
      return res.status(400).json({
        error: 'member_id, leave_type, start_date, and end_date are required.'
      });
    }
    if (String(end_date).slice(0, 10) < String(start_date).slice(0, 10)) return res.status(400).json({
      error: 'The end date must be on or after the start date.'
    });
    const remDays = reminder_days != null && reminder_days !== '' ? Number(reminder_days) : null;
    const remHours = reminder_hours != null && reminder_hours !== '' ? Number(reminder_hours) : null;
    const remMins = reminder_minutes != null && reminder_minutes !== '' ? Number(reminder_minutes) : null;
    const hasReminder = Number(remDays) > 0 || Number(remHours) > 0 || Number(remMins) > 0;
    const shouldNotify = notify_email !== undefined ? notify_email ? 1 : 0 : hasReminder ? 1 : 0;
    const {
      lastID
    } = await dbRun(`INSERT INTO leave_requests(member_id, leave_type, start_date, end_date, reason, notify_email, reminder_days, reminder_hours, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [member_id, leave_type, start_date, end_date, reason || '', shouldNotify, remDays, remHours, remMins]);
    const member = (await dbGet(`SELECT name, email FROM members WHERE id = ?`, [member_id])) as any;
    await notifyAdmins(`Leave Request: ${member?.name || 'An employee'} requested ${leave_type} leave (${start_date} to ${end_date}).${reason ? ` Reason: "${reason}"` : ''}`, '/hr?tab=leave');
    void emitWorkflowEvent('LEAVE_REQUESTED', {
      title: `${leave_type} leave`,
      person: member?.name || 'An employee',
      details: `${start_date} to ${end_date}`,
      link: '/hr?tab=leave'
    });
    const recipientEmails = await resolveMemberNotificationEmails(member_id);
    const emailRows = [{
      label: 'Name',
      value: member?.name || 'Employee'
    }, {
      label: 'Leave',
      value: leave_type
    }, {
      label: 'From',
      value: `${start_date} to ${end_date}`
    }, ...(reason ? [{
      label: 'Reason',
      value: reason
    }] : [])];
    sendBrevoEmail({
      to: recipientEmails,
      subject: `Leave Application - ${member?.name || 'Employee'} (${leave_type})`,
      htmlContent: buildNotificationHtml('Leave Application Submitted', emailRows)
    }).catch(console.error);
    let targetDateTime = String(start_date).trim();
    if (!targetDateTime.includes('T')) targetDateTime = withWorkspaceOffset(`${targetDateTime}T09:00`);
    if (hasReminder) {
      scheduleCustomReminders({
        entityType: 'leave',
        entityId: lastID,
        targetDateTime,
        recipientEmails,
        title: `Leave: ${member?.name || 'Employee'} (${leave_type})`,
        rows: emailRows,
        reminderDays: remDays,
        reminderHours: remHours,
        reminderMinutes: remMins
      }).catch(console.error);
      await notifyReminderConfigured({
        entityLabel: 'Leave',
        title: `${member?.name || 'Employee'} (${leave_type})`,
        link: '/hr?tab=leave',
        remDays,
        remHours,
        remMins,
        alsoMemberId: Number(member_id)
      });
    } else {
      schedule24And15HourReminders({
        entityType: 'leave',
        entityId: lastID,
        targetDateTime,
        recipientEmails,
        title: `Leave: ${member?.name || 'Employee'} (${leave_type})`,
        rows: emailRows
      }).catch(console.error);
    }
    res.status(201).json(await dbGet(`SELECT l.*, m.name AS member_name FROM leave_requests l JOIN members m ON l.member_id = m.id WHERE l.id = ?`, [lastID]));
  });
  app.patch('/api/leaves/:id', async (req, res) => {
    const {
      status,
      leave_type,
      start_date,
      end_date,
      reason,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (status) {
      if (!isAdmin(req)) return res.status(403).json({
        error: 'Only an administrator can review time-off requests.'
      });
      if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) return res.status(400).json({
        error: 'Choose approve or reject.'
      });
      await dbRun(`UPDATE leave_requests SET status = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`, [status, req.params.id]);
      const leaveRow = (await dbGet(`SELECT * FROM leave_requests WHERE id = ?`, [req.params.id])) as any;
      if (leaveRow) {
        const member = (await dbGet(`SELECT name FROM members WHERE id = ?`, [leaveRow.member_id])) as any;
        await notifyMember(leaveRow.member_id, `Your ${leaveRow.leave_type} leave request has been ${status}.`, '/hr?tab=leave');
        await notifyAdmins(`Leave Decision: ${member?.name || 'Employee'}'s ${leaveRow.leave_type} leave has been ${status}.`, '/hr?tab=leave');
        const recipientEmails = await resolveMemberNotificationEmails(leaveRow.member_id);
        const emailRows = [{
          label: 'Name',
          value: member?.name || 'Employee'
        }, {
          label: 'Leave',
          value: leaveRow.leave_type
        }, {
          label: 'Status',
          value: status
        }, {
          label: 'From',
          value: `${leaveRow.start_date} to ${leaveRow.end_date}`
        }];
        sendBrevoEmail({
          to: recipientEmails,
          subject: `Leave Request ${status} - ${member?.name || 'Employee'}`,
          htmlContent: buildNotificationHtml(`Leave Request ${status}`, emailRows)
        }).catch(console.error);
      }
      return res.json(await dbGet(`SELECT l.*, m.name AS member_name, m.avatar_color FROM leave_requests l JOIN members m ON l.member_id = m.id WHERE l.id = ?`, [req.params.id]));
    }
    const current = (await dbGet(`SELECT * FROM leave_requests WHERE id = ?`, [req.params.id])) as any;
    if (!current) return res.status(404).json({
      error: 'Leave request not found.'
    });
    if (!isAdmin(req)) {
      if (Number(current.member_id) !== currentUser(req).id) return res.status(403).json({
        error: 'You can only change your own requests.'
      });
      if (current.status !== 'PENDING') return res.status(400).json({
        error: 'This request has already been reviewed.'
      });
    }
    const nextDays = reminder_days !== undefined ? reminder_days === '' || reminder_days === null ? null : Number(reminder_days) : current.reminder_days ?? null;
    const nextHours = reminder_hours !== undefined ? reminder_hours === '' || reminder_hours === null ? null : Number(reminder_hours) : current.reminder_hours ?? null;
    const nextMins = reminder_minutes !== undefined ? reminder_minutes === '' || reminder_minutes === null ? null : Number(reminder_minutes) : current.reminder_minutes ?? null;
    const hasReminder = Number(nextDays) > 0 || Number(nextHours) > 0 || Number(nextMins) > 0;
    const nextNotify = notify_email !== undefined ? notify_email ? 1 : 0 : hasReminder ? 1 : current.notify_email ? 1 : 0;
    await dbRun(`UPDATE leave_requests SET leave_type = ?, start_date = ?, end_date = ?, reason = ?, notify_email = ?, reminder_days = ?, reminder_hours = ?, reminder_minutes = ? WHERE id = ?`, [leave_type !== undefined ? leave_type : current.leave_type, start_date !== undefined ? start_date : current.start_date, end_date !== undefined ? end_date : current.end_date, reason !== undefined ? reason : current.reason, nextNotify, nextDays, nextHours, nextMins, req.params.id]);
    const leaveRow = (await dbGet(`SELECT l.*, m.name AS member_name, m.avatar_color FROM leave_requests l JOIN members m ON l.member_id = m.id WHERE l.id = ?`, [req.params.id])) as any;
    if (leaveRow?.notify_email && hasReminder && leaveRow.start_date) {
      const member = (await dbGet(`SELECT name FROM members WHERE id = ?`, [leaveRow.member_id])) as any;
      let targetDateTime = String(leaveRow.start_date).trim();
      if (!targetDateTime.includes('T')) targetDateTime = withWorkspaceOffset(`${targetDateTime}T09:00`);
      const recipientEmails = await resolveMemberNotificationEmails(leaveRow.member_id);
      scheduleCustomReminders({
        entityType: 'leave',
        entityId: Number(req.params.id),
        targetDateTime,
        recipientEmails,
        title: `Updated Leave: ${member?.name || 'Employee'} (${leaveRow.leave_type})`,
        rows: [{
          label: 'Name',
          value: member?.name || 'Employee'
        }, {
          label: 'Leave',
          value: leaveRow.leave_type
        }, {
          label: 'From',
          value: `${leaveRow.start_date} to ${leaveRow.end_date}`
        }],
        reminderDays: leaveRow.reminder_days,
        reminderHours: leaveRow.reminder_hours,
        reminderMinutes: leaveRow.reminder_minutes
      }).catch(console.error);
    } else {
      dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?`, ['leave', req.params.id, 'PENDING']).catch(() => {});
    }
    return res.json(leaveRow);
  });
  app.delete('/api/leaves/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ?`, ['leave', Number(req.params.id)]);
    await dbRun(`DELETE FROM leave_requests WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
