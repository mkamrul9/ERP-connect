'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { Plus, TreePalm } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { workspaceDate } from '@/shared/workspace';
import { isPartialDay, leaveLabel, leavePeriod, leaveTypes } from './attendance.utils';
import type { LeaveRequest } from './attendance.utils';
import type { Person } from './PeoplePage';
const status = { PENDING: ['Waiting', 'warning'], APPROVED: ['Approved', 'positive'], REJECTED: ['Declined', 'negative'] } as const;
function LeaveDialog({ request, people, onClose, onSaved }: { request: LeaveRequest | null; people: Person[]; onClose: () => void; onSaved: (message: string) => void }) {
  const { user } = useAuth();
  const admin = user?.role === 'Admin';
  const editable = !request || admin || request.status === 'PENDING';
  const today = workspaceDate();
  const storedTimes = Boolean(request && isPartialDay(request));
  const [form, setForm] = useState({
    member_id: String(request?.member_id || user?.id || ''),
    leave_type: request?.leave_type.toUpperCase() || 'ANNUAL',
    start: request?.start_date.slice(0, 10) || today,
    end: request?.end_date.slice(0, 10) || today,
    from: storedTimes ? request!.start_date.slice(11, 16) : '09:00',
    to: storedTimes ? request!.end_date.slice(11, 16) : '13:00',
    reason: request?.reason || ''
  });
  const [partial, setPartial] = useState(storedTimes);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof form) => ({ value: form[key], disabled: !editable, onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value, ...(key === 'start' && event.target.value > form.end ? { end: event.target.value } : {}) }) });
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
    const body = { member_id: Number(form.member_id), leave_type: form.leave_type, start_date: partial ? `${form.start}T${form.from}` : form.start, end_date: partial ? `${form.end}T${form.to}` : form.end, reason: form.reason };
    void run(() => request ? api(`/api/leaves/${request.id}`, 'PATCH', body) : api('/api/leaves', 'POST', body), request ? 'Request updated.' : 'Request sent.');
  };
  return <Dialog title={request ? `${request.member_name || 'Time off'}` : 'Request time off'} onClose={onClose}><form onSubmit={save}>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-grid">
    {admin && !request && <label className="form-field full">For<select {...field('member_id')}>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
    <label className="form-field full">Type<select {...field('leave_type')}>{Object.entries({ ...leaveTypes, ...(leaveTypes[form.leave_type] ? {} : { [form.leave_type]: form.leave_type }) }).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="form-field">First day<input type="date" required {...field('start')} /></label><label className="form-field">Last day<input type="date" required min={form.start} {...field('end')} /></label>
    <label className="check-row full"><input type="checkbox" checked={partial} disabled={!editable} onChange={event => setPartial(event.target.checked)} />Only part of the day</label>
    {partial && <><label className="form-field">From<input type="time" required {...field('from')} /></label><label className="form-field">Until<input type="time" required {...field('to')} /></label></>}
    <label className="form-field full">Reason<textarea rows={3} maxLength={1000} placeholder="Optional" {...field('reason')} /></label>
  </div><div className="dialog-footer">{request && admin && request.status === 'PENDING' && <span className="dialog-extra"><button type="button" className="btn btn-sec" disabled={busy} onClick={() => run(() => api(`/api/leaves/${request.id}`, 'PATCH', { status: 'APPROVED' }), 'Request approved.')}>Approve</button><button type="button" className="btn-text is-danger" disabled={busy} onClick={() => run(() => api(`/api/leaves/${request.id}`, 'PATCH', { status: 'REJECTED' }), 'Request declined.')}>Decline</button></span>}<button type="button" className="btn btn-sec" onClick={onClose}>{editable ? 'Cancel' : 'Close'}</button>{editable && <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : request ? 'Save changes' : 'Send request'}</button>}</div></form></Dialog>;
}
export default function LeaveView({ people, leaves, creating, onCreate, onChanged, notify }: { people: Person[]; leaves: LeaveRequest[]; creating: boolean; onCreate: (open: boolean) => void; onChanged: () => Promise<unknown>; notify: (text: string) => void }) {
  const { user } = useAuth();
  const admin = user?.role === 'Admin';
  const [editing, setEditing] = useState<LeaveRequest | null>(null);
  const [busy, setBusy] = useState(0);
  const decide = async (request: LeaveRequest, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(request.id);
    try {
      await api(`/api/leaves/${request.id}`, 'PATCH', { status: decision });
      notify(decision === 'APPROVED' ? 'Request approved.' : 'Request declined.');
      await onChanged();
    } catch (failure) {
      notify(errorText(failure));
    } finally {
      setBusy(0);
    }
  };
  const close = () => {
    setEditing(null);
    onCreate(false);
  };
  const waiting = leaves.filter(request => request.status === 'PENDING');
  const reviewed = leaves.filter(request => request.status !== 'PENDING');
  const row = (request: LeaveRequest) => <li key={request.id}><button className="record-open" onClick={() => setEditing(request)}><Avatar name={request.member_name} size={36} /><span><strong>{admin ? request.member_name : `${leaveLabel(request.leave_type)} leave`}</strong><small>{admin && `${leaveLabel(request.leave_type)} · `}{leavePeriod(request)}{request.reason && ` · ${request.reason}`}</small></span></button>{admin && request.status === 'PENDING' ? <span className="leave-actions"><button className="btn btn-primary" disabled={busy === request.id} onClick={() => decide(request, 'APPROVED')}>Approve</button><button className="btn btn-sec" disabled={busy === request.id} onClick={() => decide(request, 'REJECTED')}>Decline</button></span> : <span className={`status-pill ${status[request.status]?.[1] || ''}`}>{status[request.status]?.[0] || request.status}</span>}</li>;
  return <>
    {!leaves.length ? <section className="overview-panel empty-state"><TreePalm size={30} /><strong>No time-off requests</strong><button className="btn btn-primary" onClick={() => onCreate(true)}><Plus size={16} />Request time off</button></section> : <>
      {waiting.length > 0 && <section className="overview-panel"><div className="panel-heading"><h2>Waiting for a decision <span className="count-pill">{waiting.length}</span></h2></div><ul className="leave-list">{waiting.map(row)}</ul></section>}
      {reviewed.length > 0 && <section className="overview-panel"><div className="panel-heading"><h2>Reviewed</h2></div><ul className="leave-list">{reviewed.map(row)}</ul></section>}
    </>}
    {(creating || editing) && <LeaveDialog key={editing?.id || 'new'} request={editing} people={people} onClose={close} onSaved={message => {
      close();
      notify(message);
      void onChanged();
    }} />}
  </>;
}
