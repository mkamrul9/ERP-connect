import { dbAll, dbGet, dbRun } from '../database/database.js';
import { workspaceDate } from '../../shared/workspace.js';
import type { WorkflowTrigger } from '../../shared/workflows.js';
import { workflowTriggers } from '../../shared/workflows.js';
import { buildNotificationHtml, isEmailConfigured, resolveMemberNotificationEmails, sendBrevoEmail } from './email-service.js';
import { notifyAdmins } from './notification-service.js';
interface WorkflowContext {
  title: string;
  person?: string;
  details?: string;
  link?: string;
}
const fill = (template: string, context: WorkflowContext) => template.replace(/\{(title|person|details)\}/g, (_match, key: 'title' | 'person' | 'details') => context[key] || '');

/**
 * Runs every active rule for an event. Failures are recorded against the rule and
 * never affect the change that triggered it. Tasks created here do not emit events,
 * so rules cannot trigger one another endlessly.
 */
export async function emitWorkflowEvent(event: WorkflowTrigger, context: WorkflowContext) {
  try {
    const rules = await dbAll('SELECT * FROM automations WHERE trigger_event = ? AND is_active = 1', [event]);
    for (const rule of rules) {
      let status = 'SUCCESS';
      let details = '';
      try {
        const message = fill(rule.action_payload?.trim() || `${workflowTriggers[event]}: {title}`, context);
        if (rule.action_type === 'NOTIFY_ADMINS') {
          await notifyAdmins(message, context.link || '/');
          details = message;
        } else if (rule.action_type === 'CREATE_TASK') {
          const owner = await dbGet("SELECT id, name FROM members WHERE role = 'Admin' ORDER BY id LIMIT 1");
          await dbRun(`INSERT INTO tasks (title, description, task_date, action_type, priority, status, assigned_to) VALUES (?, ?, ?, ?, ?, ?, ?)`, [message.slice(0, 250), `Created by the workflow “${rule.name}”. ${context.details || ''}`.trim(), workspaceDate(), 'REMINDER', 'ORANGE', 'PENDING', owner?.id ?? null]);
          details = `Task created for ${owner?.name || 'the team'}: ${message}`;
        } else if (rule.action_type === 'SEND_EMAIL') {
          const recipients = await resolveMemberNotificationEmails();
          if (!isEmailConfigured()) throw new Error('Email is not set up yet. Add it in Settings.');
          if (!recipients.length) throw new Error('No administrator has a deliverable email address.');
          const result = await sendBrevoEmail({ to: recipients, subject: message.slice(0, 180), htmlContent: buildNotificationHtml(rule.name, [{ label: 'Update', value: message }, ...(context.person ? [{ label: 'Person', value: context.person }] : []), ...(context.details ? [{ label: 'Details', value: context.details }] : [])]) });
          if (!result.success) throw new Error('The email service rejected the message.');
          details = `Emailed ${recipients.length} administrator${recipients.length === 1 ? '' : 's'}`;
        } else details = message;
      } catch (error) {
        status = 'FAILED';
        details = error instanceof Error ? error.message : 'The action could not be completed.';
      }
      await dbRun('INSERT INTO automation_logs (automation_id, status, details) VALUES (?, ?, ?)', [rule.id, status, details.slice(0, 500)]);
    }
  } catch (error) {
    console.error('[Workflows] Could not process', event, error);
  }
}
