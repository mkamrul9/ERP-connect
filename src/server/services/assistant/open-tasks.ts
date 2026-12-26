import { dbAll } from '../../database/database.js';
import type { SessionUser } from '../../middleware/authentication.js';
import { withWorkspaceOffset, workspaceDate } from '../../../shared/workspace.js';

/** Unfinished tasks this person may see, with their deadlines worked out in the company's time zone. */
export async function openTasks(user: SessionUser) {
  const rows = await dbAll(`SELECT t.id, t.title, t.assigned_to, t.deadline, t.task_date, t.priority, t.status, m.name AS assignee FROM tasks t LEFT JOIN members m ON t.assigned_to = m.id WHERE (t.is_archived = 0 OR t.is_archived IS NULL) AND t.status <> 'DONE'${user.role === 'Admin' ? '' : ' AND t.assigned_to = ?'} ORDER BY t.deadline`, user.role === 'Admin' ? [] : [user.id]);
  const now = Date.now();
  return rows.map(row => {
    const due = row.deadline ? new Date(withWorkspaceOffset(String(row.deadline))) : null;
    return { ...row, due, overdue: Boolean(due && due.getTime() < now), dueToday: Boolean(due && !isNaN(due.getTime()) && workspaceDate(due) === workspaceDate()) };
  });
}
