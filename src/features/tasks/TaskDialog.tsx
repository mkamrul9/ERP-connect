'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { formatDateTime, withWorkspaceOffset, workspaceInput } from '@/shared/workspace';
import { ACTION_KEYS, ACTION_MAP } from './task.constants';
import type { Member, Task } from './task.types';
const text = (value: number | null | undefined) => Number(value) > 0 ? String(value) : '';
export default function TaskDialog({ task, members, date, onClose, onSaved }: { task: Task | null; members: Member[]; date: string; onClose: () => void; onSaved: (message: string) => void }) {
  const { user } = useAuth();
  const admin = user?.role === 'Admin';
  // Team members plan their own work, but only change the status afterwards.
  const locked = Boolean(task && !admin);
  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    assigned_to: String(task ? task.assigned_to ?? '' : user?.id ?? ''),
    action_type: task?.action_type || 'REMINDER',
    recipient: task?.recipient || '',
    priority: task?.priority || 'GREEN',
    status: task?.status === 'DUE' ? 'WIP' : task?.status || 'PENDING',
    deadline: workspaceInput(task?.deadline),
    reminder_days: text(task?.reminder_days),
    reminder_hours: text(task?.reminder_hours),
    reminder_minutes: text(task?.reminder_minutes)
  });
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof form) => ({ value: form[key], disabled: locked && key !== 'status', onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onSaved(message);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const number = (value: string) => Number(value) > 0 ? Number(value) : null;
    const body = locked ? { status: form.status } : { ...form, assigned_to: Number(form.assigned_to) || null, deadline: form.deadline ? withWorkspaceOffset(form.deadline) : null, reminder_days: number(form.reminder_days), reminder_hours: number(form.reminder_hours), reminder_minutes: number(form.reminder_minutes), notify_email: 1 };
    void run(() => task ? api(`/api/tasks/${task.id}`, 'PATCH', body) : api('/api/tasks', 'POST', { ...body, task_date: date }), task ? 'Task saved.' : 'Task added.');
  };
  if (confirming && task) return <Dialog title="Delete this task?" onClose={() => setConfirming(false)}>{error && <div className="form-error" role="alert">{error}</div>}<p className="dialog-note">“{task.title}” is removed for good. Archive it instead to keep a record.</p><div className="dialog-footer"><button className="btn btn-sec" onClick={() => setConfirming(false)}>Keep task</button><button className="btn btn-danger" disabled={busy} onClick={() => run(() => api(`/api/tasks/${task.id}`, 'DELETE'), 'Task deleted.')}>Delete task</button></div></Dialog>;
  return <Dialog title={task ? 'Task' : 'New task'} onClose={onClose}><form onSubmit={save}>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-grid">
    <label className="form-field full">What needs doing? *<input required maxLength={300} {...field('title')} /></label>
    <label className="form-field full">Details<textarea rows={3} maxLength={4000} {...field('description')} /></label>
    {admin && <label className="form-field">Assigned to<select {...field('assigned_to')}><option value="">Nobody yet</option>{members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>}
    <label className="form-field">Status<select {...field('status')}><option value="PENDING">To do</option><option value="WIP">In progress</option><option value="DONE">Done</option></select></label>
    <label className="form-field">Deadline{locked ? <input disabled value={formatDateTime(task?.deadline)} /> : <input type="datetime-local" {...field('deadline')} />}</label>
    <label className="form-field">Priority<select {...field('priority')}><option value="GREEN">Normal</option><option value="ORANGE">High</option><option value="RED">Urgent</option></select></label>
    <label className="form-field">Type<select {...field('action_type')}>{ACTION_KEYS.map(key => <option key={key} value={key}>{ACTION_MAP[key]!.label}</option>)}</select></label>
    <label className="form-field">Contact or recipient<input maxLength={200} {...field('recipient')} /></label>
  </div>
    {!locked && form.deadline && <details className="more-details" open={Boolean(form.reminder_days || form.reminder_hours || form.reminder_minutes)}><summary>Remind before the deadline</summary><div className="reminder-fields"><label>Days<input type="number" min="0" max="365" {...field('reminder_days')} /></label><label>Hours<input type="number" min="0" max="23" {...field('reminder_hours')} /></label><label>Minutes<input type="number" min="0" max="59" {...field('reminder_minutes')} /></label></div></details>}
    <div className="dialog-footer">{task && admin && <span className="dialog-extra"><button type="button" className="btn-text" disabled={busy} onClick={() => run(() => api(`/api/tasks/${task.id}`, 'PATCH', { is_archived: task.is_archived ? 0 : 1 }), task.is_archived ? 'Task restored.' : 'Task archived.')}>{task.is_archived ? 'Restore' : 'Archive'}</button><button type="button" className="btn-text is-danger" onClick={() => setConfirming(true)}>Delete</button></span>}<button type="button" className="btn btn-sec" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : task ? 'Save changes' : 'Add task'}</button></div>
  </form></Dialog>;
}
