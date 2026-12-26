import type { Application } from 'express';
import { currentUser, isAdmin, requireRole } from '../middleware/authentication.js';
import { formatDateTime, workspaceDate } from '../../shared/workspace.js';
import { emitWorkflowEvent } from '../services/workflow-engine.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { sendBrevoEmail, resolveMemberNotificationEmails, schedule24And15HourReminders, scheduleCustomReminders, buildNotificationHtml } from '../services/email-service.js';
import { notifyMember, notifyReminderConfigured } from '../services/notification-service.js';
export function registerTasksRoutes(app: Application) {
  app.get('/api/tasks', async (req, res) => {
    const requestingUser = (req as any).user;
    const date = req.query.date as string || workspaceDate();
    const includeArchived = req.query.archived === 'true';
    const archiveFilter = includeArchived ? 't.is_archived = 1' : '(t.is_archived = 0 OR t.is_archived IS NULL)';
    const baseJoin = `
        SELECT t.*, m.name AS assignee_name, m.avatar_color AS assignee_color
        FROM tasks t
        LEFT JOIN members m ON t.assigned_to = m.id
      `;
    const dateFilter = `(date(t.task_date) = date(?) OR (date(t.task_date) < date(?) AND t.status != 'DONE'))`;
    const orderBy = `ORDER BY t.task_date DESC, t.created_at DESC`;
    if (requestingUser?.role !== 'Admin') {
      return res.json(await dbAll(`${baseJoin} WHERE ${dateFilter} AND ${archiveFilter} AND t.assigned_to = ? ${orderBy}`, [date, date, requestingUser?.id]));
    }
    res.json(await dbAll(`${baseJoin} WHERE ${dateFilter} AND ${archiveFilter} ${orderBy}`, [date, date]));
  });
  // Employees plan their own work; only administrators assign tasks to others.
  app.post('/api/tasks', async (req, res) => {
    if (!isAdmin(req)) req.body.assigned_to = currentUser(req).id;
    const {
      title,
      description,
      deadline,
      priority,
      assigned_to,
      task_date,
      action_type,
      recipient,
      status,
      notify_email,
      reminder_days,
      reminder_hours,
      reminder_minutes
    } = req.body;
    if (!String(title || '').trim()) return res.status(400).json({
      error: 'Title is required.'
    });
    const date = task_date || workspaceDate();
    const remDays = reminder_days != null && reminder_days !== '' ? Number(reminder_days) : null;
    const remHours = reminder_hours != null && reminder_hours !== '' ? Number(reminder_hours) : null;
    const remMins = reminder_minutes != null && reminder_minutes !== '' ? Number(reminder_minutes) : null;
    const hasReminder = remDays && remDays > 0 || remHours && remHours > 0 || remMins && remMins > 0;
    const initialStatus = ['PENDING', 'WIP', 'DONE'].includes(status) ? status : 'PENDING';
    const {
      lastID
    } = await dbRun(`INSERT INTO tasks(title, description, deadline, priority, assigned_to, task_date, action_type, recipient, status, notify_email, reminder_days, reminder_hours, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [title, description || '', deadline || null, priority || 'GREEN', assigned_to || null, date, action_type || 'STUDY', recipient || '', initialStatus, 1, remDays, remHours, remMins]);
    const newTask = (await dbGet(`SELECT t.*, m.name AS assignee_name, m.avatar_color AS assignee_color
         FROM tasks t LEFT JOIN members m ON t.assigned_to = m.id
         WHERE t.id = ?`, [lastID])) as any;
    void emitWorkflowEvent('TASK_CREATED', {
      title,
      person: newTask?.assignee_name || 'Unassigned',
      details: deadline ? `Due ${deadline}` : 'No deadline',
      link: '/dashboard'
    });
    if (assigned_to && Number(assigned_to) !== currentUser(req).id) {
      const assignee = (await dbGet(`SELECT name FROM members WHERE id = ?`, [assigned_to])) as any;
      await notifyMember(assigned_to, `New Task Assigned: "${title}"`, '/dashboard');
      const emails = await resolveMemberNotificationEmails(assigned_to);
      const emailHtml = buildNotificationHtml('New Task Assigned', [{
        label: 'Name',
        value: assignee?.name || 'Assigned Member'
      }, {
        label: 'Task',
        value: title
      }, {
        label: 'Status',
        value: initialStatus
      }, {
        label: 'Deadline',
        value: deadline ? formatDateTime(deadline) : 'No Deadline'
      }, {
        label: 'Contact',
        value: recipient || '—'
      }]);
      sendBrevoEmail({
        to: emails,
        subject: `New Task - ${title}`,
        htmlContent: emailHtml
      }).catch(console.error);
      if (deadline && !hasReminder) {
        schedule24And15HourReminders({
          entityType: 'task',
          entityId: lastID,
          targetDateTime: deadline,
          recipientEmails: emails,
          title: `Task Deadline: ${title}`,
          rows: [{
            label: 'Name',
            value: assignee?.name || 'Assigned Member'
          }, {
            label: 'Task',
            value: title
          }, {
            label: 'Deadline',
            value: formatDateTime(deadline)
          }]
        }).catch(console.error);
      }
    }
    if (hasReminder && deadline) {
      const emails = await resolveMemberNotificationEmails(assigned_to || 'Admin');
      scheduleCustomReminders({
        entityType: 'task',
        entityId: lastID,
        targetDateTime: deadline,
        recipientEmails: emails,
        title,
        rows: [{
          label: 'Task',
          value: title
        }, {
          label: 'Assignee',
          value: newTask?.assignee_name || '—'
        }, {
          label: 'Deadline',
          value: formatDateTime(deadline)
        }],
        reminderDays: remDays,
        reminderHours: remHours,
        reminderMinutes: remMins
      }).catch(console.error);
      await notifyReminderConfigured({
        entityLabel: 'Task',
        title,
        link: '/dashboard',
        remDays,
        remHours,
        remMins,
        alsoMemberId: assigned_to ? Number(assigned_to) : null
      });
    }
    res.status(201).json(newTask);
  });
  app.patch('/api/tasks/:id', async (req, res) => {
    const requestingUser = (req as any).user;
    const oldTask = (await dbGet(`SELECT t.*, m.name AS assignee_name FROM tasks t LEFT JOIN members m ON t.assigned_to = m.id WHERE t.id = ?`, [req.params.id])) as any;
    if (!oldTask) return res.status(404).json({
      error: 'This task no longer exists.'
    });
    if (requestingUser?.role !== 'Admin') {
      if (!oldTask || Number(oldTask.assigned_to) !== Number(requestingUser?.id)) {
        return res.status(403).json({
          error: 'You can only update tasks assigned to you.'
        });
      }
      if (Object.keys(req.body).some(k => k !== 'status')) {
        return res.status(403).json({
          error: 'Employees may only update task status.'
        });
      }
    }
    if ('status' in req.body && !['PENDING', 'WIP', 'DONE'].includes(req.body.status)) return res.status(400).json({
      error: 'Choose to do, in progress or done.'
    });
    if ('title' in req.body && !String(req.body.title || '').trim()) return res.status(400).json({
      error: 'Title is required.'
    });
    const ALLOWED_FIELDS = ['status', 'priority', 'title', 'description', 'deadline', 'assigned_to', 'action_type', 'recipient', 'is_archived', 'notify_email', 'reminder_days', 'reminder_hours', 'reminder_minutes'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const key of ALLOWED_FIELDS) {
      if (key in req.body) {
        updates.push(`${key} = ?`);
        values.push(req.body[key] ?? null);
      }
    }
    if (updates.length > 0) {
      values.push(req.params.id);
      await dbRun(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`, values);
    }
    const updatedTask = (await dbGet(`SELECT t.*, m.name AS assignee_name, m.avatar_color AS assignee_color
         FROM tasks t LEFT JOIN members m ON t.assigned_to = m.id WHERE t.id = ?`, [req.params.id])) as any;
    const reminderChanged = 'reminder_days' in req.body || 'reminder_hours' in req.body || 'reminder_minutes' in req.body || 'deadline' in req.body || 'notify_email' in req.body;
    if (updatedTask && reminderChanged) {
      const hasReminder = Number(updatedTask.reminder_days) > 0 || Number(updatedTask.reminder_hours) > 0 || Number(updatedTask.reminder_minutes) > 0;
      if (updatedTask.notify_email && hasReminder && updatedTask.deadline) {
        const emails = await resolveMemberNotificationEmails(updatedTask.assigned_to || 'Admin');
        scheduleCustomReminders({
          entityType: 'task',
          entityId: Number(req.params.id),
          targetDateTime: updatedTask.deadline,
          recipientEmails: emails,
          title: updatedTask.title,
          rows: [{
            label: 'Task',
            value: updatedTask.title
          }, {
            label: 'Assignee',
            value: updatedTask.assignee_name || '—'
          }, {
            label: 'Deadline',
            value: formatDateTime(updatedTask.deadline)
          }],
          reminderDays: updatedTask.reminder_days,
          reminderHours: updatedTask.reminder_hours,
          reminderMinutes: updatedTask.reminder_minutes
        }).catch(console.error);
      } else {
        dbRun(`DELETE FROM email_jobs WHERE entity_type = ? AND entity_id = ? AND status = ?`, ['task', req.params.id, 'PENDING']).catch(() => {});
      }
    }
    if (oldTask && updatedTask && req.body.status && req.body.status !== oldTask.status) {
      const msg = `Task Status: "${updatedTask.title}" marked as ${req.body.status} by ${requestingUser?.name || 'employee'}.`;
      const admins = (await dbAll(`SELECT id FROM members WHERE role = 'Admin'`)) as any[];
      for (const a of admins) {
        await dbRun(`INSERT INTO notifications(member_id, message, link) VALUES (?, ?, ?)`, [a.id, msg, '/dashboard']);
      }
    }
    if (oldTask && req.body.assigned_to && req.body.assigned_to !== oldTask.assigned_to) {
      await notifyMember(req.body.assigned_to, `You have been assigned a task: "${updatedTask?.title}"`, '/dashboard');
    }
    res.json(updatedTask);
  });
  app.delete('/api/tasks/:id', requireRole('Admin'), async (req, res) => {
    await dbRun(`DELETE FROM tasks WHERE id = ?`, [req.params.id]);
    res.json({
      ok: true
    });
  });
}
