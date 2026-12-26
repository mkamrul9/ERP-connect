import { dbAll, dbGet, dbRun, tenantStorage } from '../database/database.js';
import { processDueEmailJobs } from './email-service.js';
import { parseDbDate } from '../lib/dates.js';
import { withWorkspaceOffset, workspaceDate } from '../../shared/workspace.js';
import { notifyMember, notifyAdmins } from './notification-service.js';
export const runReminderCycle = async () => {
  const now = new Date();
  try {
    const creds = (await dbAll(`SELECT * FROM credentials`)) as any[];
    for (const c of creds) {
      if (!c.expiry_date || !c.notify_email) continue;
      const exp = new Date(withWorkspaceOffset(`${c.expiry_date}T09:00`));
      if (isNaN(exp.getTime())) continue;
      const diffMs = exp.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (1000 * 60));
      const dayRem = Number(c.reminder_days);
      const hrRem = Number(c.reminder_hours);
      const minRem = Number(c.reminder_minutes);
      if (Number.isFinite(dayRem) && dayRem > 0 && diffMinutes === dayRem * 1440) {
        await notifyAdmins(`Credential Reminder: "${c.name}" expires in ${dayRem} day(s).`, '/credentials');
      }
      if (Number.isFinite(hrRem) && hrRem > 0 && diffMinutes === hrRem * 60) {
        await notifyAdmins(`Credential Reminder: "${c.name}" expires in ${hrRem} hour(s).`, '/credentials');
      }
      if (Number.isFinite(minRem) && minRem > 0 && diffMinutes === minRem) {
        await notifyAdmins(`Credential Reminder: "${c.name}" expires in ${minRem} minute(s).`, '/credentials');
      }
      if ((!Number.isFinite(dayRem) || dayRem <= 0) && c.reminder_days_before) {
        const daysArr = String(c.reminder_days_before).split(',').map((d: string) => parseInt(d.trim(), 10)).filter(Number.isFinite);
        const match = daysArr.find(days => diffMinutes === days * 1440);
        if (match) await notifyAdmins(`Credential Reminder: "${c.name}" expires in ${match} day(s).`, '/credentials');
      }
    }
  } catch (e) {
    console.error('[Cron] Credentials reminder error:', e);
  }
  try {
    const meetings = (await dbAll(`SELECT * FROM meetings`)) as any[];
    for (const m of meetings) {
      if (!m.scheduled_at || !m.notify_email) continue;
      let schedStr = m.scheduled_at instanceof Date ? m.scheduled_at.toISOString() : String(m.scheduled_at).trim();
      schedStr = withWorkspaceOffset(schedStr);
      const scheduledTime = new Date(schedStr);
      if (isNaN(scheduledTime.getTime())) continue;
      const diffMs = scheduledTime.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (1000 * 60));
      const dayRem = Number(m.reminder_days);
      const hrRem = Number(m.reminder_hours);
      const minRem = Number(m.reminder_minutes);
      if (Number.isFinite(dayRem) && dayRem > 0 && diffMinutes === dayRem * 1440) {
        await notifyAdmins(`Meeting Reminder: "${m.title}" in ${dayRem} day(s).`, '/meetings');
      }
      if (Number.isFinite(hrRem) && hrRem > 0 && diffMinutes === hrRem * 60) {
        await notifyAdmins(`Meeting Reminder: "${m.title}" in ${hrRem} hour(s).`, '/meetings');
      }
      if (Number.isFinite(minRem) && minRem > 0 && diffMinutes === minRem) {
        await notifyAdmins(`Meeting Reminder: "${m.title}" in ${minRem} minute(s).`, '/meetings');
      }
      if ((!Number.isFinite(minRem) || minRem <= 0) && m.reminder_minutes_before) {
        const minsArr = String(m.reminder_minutes_before).split(',').map((s: string) => parseInt(s.trim(), 10)).filter((n: number) => Number.isFinite(n) && n > 0);
        if (minsArr.includes(diffMinutes)) {
          await notifyAdmins(`Meeting Reminder: "${m.title}" in ${diffMinutes} minute(s).`, '/meetings');
        }
      }
    }
  } catch (e) {
    console.error('[Cron] Meetings reminder error:', e);
  }
  try {
    const tenders = (await dbAll(`SELECT * FROM tenders`)) as any[];
    for (const t of tenders) {
      if (!t.submission_deadline || ['SUBMITTED', 'WON', 'LOST'].includes(t.status)) continue;
      if (!t.notify_email) continue;
      let dlStr = String(t.submission_deadline).trim();
      dlStr = withWorkspaceOffset(dlStr);
      const deadline = new Date(dlStr);
      if (isNaN(deadline.getTime())) continue;
      const diffMs = deadline.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (1000 * 60));
      const dayRem = Number(t.reminder_days);
      const hrRem = Number(t.reminder_hours);
      const minRem = Number(t.reminder_minutes);
      if (Number.isFinite(dayRem) && dayRem > 0 && diffMinutes === dayRem * 1440) {
        await notifyAdmins(`Tender Reminder: "${t.title}" closes in ${dayRem} day(s).`, '/tenders');
      }
      if (Number.isFinite(hrRem) && hrRem > 0 && diffMinutes === hrRem * 60) {
        await notifyAdmins(`Tender Reminder: "${t.title}" closes in ${hrRem} hour(s).`, '/tenders');
      }
      if (Number.isFinite(minRem) && minRem > 0 && diffMinutes === minRem) {
        await notifyAdmins(`Tender Reminder: "${t.title}" closes in ${minRem} minute(s).`, '/tenders');
      }
    }
  } catch (e) {
    console.error('[Cron] Tenders reminder error:', e);
  }
  try {
    const reminderTasks = (await dbAll(`SELECT * FROM tasks WHERE status != 'DONE' AND deadline IS NOT NULL AND notify_email = 1`)) as any[];
    const admins = new Set((await dbAll(`SELECT id FROM members WHERE role = 'Admin'`)).map(admin => Number(admin.id)));
    for (const t of reminderTasks) {
      const remind = async (message: string, link: string) => {
        await notifyAdmins(message, link);
        if (t.assigned_to && !admins.has(Number(t.assigned_to))) await notifyMember(t.assigned_to, message, link);
      };
      let dlStr = String(t.deadline).trim();
      dlStr = withWorkspaceOffset(dlStr);
      const deadline = new Date(dlStr);
      if (isNaN(deadline.getTime())) continue;
      const diffMs = deadline.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (1000 * 60));
      const dayRem = Number(t.reminder_days);
      const hrRem = Number(t.reminder_hours);
      const minRem = Number(t.reminder_minutes);
      if (Number.isFinite(dayRem) && dayRem > 0 && diffMinutes === dayRem * 1440) {
        await remind(`Task Reminder: "${t.title}" due in ${dayRem} day(s).`, '/dashboard');
      }
      if (Number.isFinite(hrRem) && hrRem > 0 && diffMinutes === hrRem * 60) {
        await remind(`Task Reminder: "${t.title}" due in ${hrRem} hour(s).`, '/dashboard');
      }
      if (Number.isFinite(minRem) && minRem > 0 && diffMinutes === minRem) {
        await remind(`Task Reminder: "${t.title}" due in ${minRem} minute(s).`, '/dashboard');
      }
      if (t.action_type === 'REMINDER' && t.assigned_to) {
        const taskDiffMins = Math.round((deadline.getTime() - now.getTime()) / (1000 * 60));
        if (taskDiffMins <= 30 && taskDiffMins >= 0) {
          const existingNotif = await dbGet(`SELECT id FROM notifications WHERE member_id = ? AND message LIKE ?`, [t.assigned_to, `%The task "${t.title}"%`]);
          if (!existingNotif) {
            const timeLabel = taskDiffMins <= 1 ? 'less than a minute' : `${taskDiffMins} minutes`;
            await notifyMember(t.assigned_to, `Reminder: The task "${t.title}" is due in ${timeLabel}!`, '/dashboard');
          }
        }
      }
    }
  } catch (e) {
    console.error('[Cron] Tasks reminder error:', e);
  }
  try {
    const leaveRows = (await dbAll(`SELECT l.*, m.name AS member_name
         FROM leave_requests l LEFT JOIN members m ON l.member_id = m.id
         WHERE l.notify_email = 1 AND l.status NOT IN ('REJECTED', 'CANCELLED')`)) as any[];
    for (const l of leaveRows) {
      if (!l.start_date) continue;
      let dlStr = String(l.start_date).trim();
      if (!dlStr.includes('T')) dlStr = withWorkspaceOffset(`${dlStr}T09:00`);
      const deadline = new Date(dlStr);
      if (isNaN(deadline.getTime())) continue;
      const diffMs = deadline.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (1000 * 60));
      const dayRem = Number(l.reminder_days);
      const hrRem = Number(l.reminder_hours);
      const minRem = Number(l.reminder_minutes);
      const who = l.member_name || 'Employee';
      if (Number.isFinite(dayRem) && dayRem > 0 && diffMinutes === dayRem * 1440) {
        await notifyAdmins(`Leave Reminder: ${who} (${l.leave_type}) starts in ${dayRem} day(s).`, '/hr?tab=leave');
      }
      if (Number.isFinite(hrRem) && hrRem > 0 && diffMinutes === hrRem * 60) {
        await notifyAdmins(`Leave Reminder: ${who} (${l.leave_type}) starts in ${hrRem} hour(s).`, '/hr?tab=leave');
      }
      if (Number.isFinite(minRem) && minRem > 0 && diffMinutes === minRem) {
        await notifyAdmins(`Leave Reminder: ${who} (${l.leave_type}) starts in ${minRem} minute(s).`, '/hr?tab=leave');
      }
    }
  } catch (e) {
    console.error('[Cron] Leaves reminder error:', e);
  }
  try {
    const timeoutRow = (await dbGet(`SELECT value FROM settings WHERE key = 'auto_checkout_timeout_minutes'`)) as any;
    const enabledRow = (await dbGet(`SELECT value FROM settings WHERE key = 'wifi_auto_attendance_enabled'`)) as any;
    const isEnabled = enabledRow?.value === 'true';
    const timeoutMins = parseInt(timeoutRow?.value || '40', 10);
    if (isEnabled) {
      const cutoff = Date.now() - timeoutMins * 60 * 1000;
      // Compared as times, not in SQL: SQLite stores last_seen as text in another format than ISO.
      const expiredSessions = ((await dbAll(`SELECT a.member_id, a.last_seen, m.name FROM active_sessions a JOIN members m ON a.member_id = m.id WHERE a.is_wifi = 1`)) as any[]).filter(session => parseDbDate(session.last_seen).getTime() < cutoff);
      for (const s of expiredSessions) {
        const today = workspaceDate();
        const recent = await dbAll(`SELECT action_type, timestamp FROM attendance WHERE member_id = ? ORDER BY id DESC LIMIT 6`, [s.member_id]);
        const recorded = (type: string) => recent.some(row => row.action_type === type && workspaceDate(parseDbDate(row.timestamp)) === today);
        const hasIn = recorded('IN');
        const hasOut = recorded('OUT');
        if (hasIn && !hasOut) {
          await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'OUT', ?)`, [s.member_id, new Date().toISOString()]);
          console.log(`[Cron] Auto check-out: ${s.name} (${timeoutMins}m Wi-Fi timeout).`);
        }
        await dbRun(`DELETE FROM active_sessions WHERE member_id = ?`, [s.member_id]);
      }
    }
  } catch (e) {
    console.error('[Cron] Wi-Fi auto-checkout error:', e);
  }
  try {
    await processDueEmailJobs();
  } catch (e) {
    console.error('[Cron] Brevo email jobs error:', e);
  }
};

/** Returns a disposer so servers and tests can stop the background worker. */
export function startReminderScheduler() {
  const tick = async () => {
    try {
      const tenants = await dbAll('SELECT id FROM tenants');
      for (const tenant of tenants) await tenantStorage.run(tenant.id, runReminderCycle);
    } catch (error) {
      console.error('[Reminders] Unable to run workspace reminders:', error);
    }
  };
  void tick();
  const interval = setInterval(tick, 60_000);
  interval.unref();
  return () => clearInterval(interval);
}
