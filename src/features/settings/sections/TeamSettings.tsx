'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
interface Member {
  id: number;
  name: string;
  email: string;
  role: string;
  job_title?: string | null;
}
const blank = { name: '', email: '', role: 'Employee', job_title: '', password: '' };

/** Easy to read out loud, and replaced by the member at their first sign-in. */
const temporaryPassword = () => [...crypto.getRandomValues(new Uint32Array(12))].map((value, index) => (index % 4 === 0 && index ? '-' : '') + 'abcdefghjkmnpqrstuvwxyz23456789'[value % 31]).join('');
export default function TeamSettings({ notify }: { notify: (text: string) => void }) {
  const { user, refresh } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Member[]>('/api/members').then(rows => {
    setMembers(rows);
    setError('');
  }).catch(failure => setError(errorText(failure))), []);
  useEffect(() => void load(), [load]);
  const open = (member: Member | 'new') => {
    setForm(member === 'new' ? { ...blank, password: temporaryPassword() } : { name: member.name, email: member.email || '', role: member.role, job_title: member.job_title || '', password: '' });
    setFormError('');
    setEditing(member);
  };
  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setFormError('');
    try {
      await action();
      setEditing(null);
      setRemoving(null);
      notify(message);
      await Promise.all([load(), refresh()]);
    } catch (failure) {
      setFormError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(() => editing === 'new' ? api('/api/members', 'POST', form) : api(`/api/members/${(editing as Member).id}`, 'PUT', form), editing === 'new' ? `${form.name} added.` : 'Changes saved.');
  };
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  return <section className="overview-panel"><div className="panel-heading"><h2>Team <span className="count-pill">{members.length}</span></h2><button className="btn btn-primary" onClick={() => open('new')}><Plus size={16} />Add member</button></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <ul className="member-list">{members.map(member => <li key={member.id}><Avatar name={member.name} size={36} /><div><strong>{member.name}{member.id === user?.id && <span className="muted"> (you)</span>}</strong><small>{[member.job_title, member.email].filter(Boolean).join(' · ')}</small></div><span className={`status-pill ${member.role === 'Admin' ? 'neutral' : ''}`}>{member.role === 'Admin' ? 'Administrator' : member.role}</span><button className="icon-button" onClick={() => open(member)} aria-label={`Edit ${member.name}`}><Pencil size={16} /></button><button className="icon-button" disabled={member.id === user?.id} onClick={() => {
          setFormError('');
          setRemoving(member);
        }} aria-label={`Remove ${member.name}`}><Trash2 size={16} /></button></li>)}</ul>
    {editing && <Dialog title={editing === 'new' ? 'Add member' : `Edit ${editing.name}`} onClose={() => setEditing(null)}><form onSubmit={save}>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="form-grid">
      <label className="form-field">Name *<input required maxLength={120} {...field('name')} /></label><label className="form-field">Job title<input maxLength={120} placeholder="Optional" {...field('job_title')} /></label>
      <label className="form-field full">Work email *<input type="email" required {...field('email')} /></label>
      <label className="form-field full">Access<select {...field('role')}>{[...new Set(['Employee', 'Admin', form.role])].map(role => <option key={role} value={role}>{role === 'Admin' ? 'Administrator' : role}</option>)}</select><small>{form.role === 'Admin' ? 'Sees and changes everything, including finances and settings.' : 'Sees their own tasks, attendance and time off.'}</small></label>
      <label className="form-field full">{editing === 'new' ? 'Temporary password *' : 'New password'}<input required={editing === 'new'} minLength={8} autoComplete="off" spellCheck={false} placeholder={editing === 'new' ? '' : 'Leave empty to keep the current one'} {...field('password')} /><small>Share it privately. They choose their own when they sign in.</small></label>
    </div><div className="dialog-footer"><button type="button" className="btn btn-sec" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Add member' : 'Save changes'}</button></div></form></Dialog>}
    {removing && <Dialog title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>{formError && <div className="form-error" role="alert">{formError}</div>}<p className="dialog-note">They lose access immediately. Tasks assigned to them become unassigned.</p><div className="dialog-footer"><button className="btn btn-sec" onClick={() => setRemoving(null)}>Keep member</button><button className="btn btn-danger" disabled={busy} onClick={() => run(() => api(`/api/members/${removing.id}`, 'DELETE'), `${removing.name} removed.`)}>Remove member</button></div></Dialog>}
  </section>;
}
