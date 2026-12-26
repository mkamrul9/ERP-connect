'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Workflow } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import Dialog from '@/components/ui/Dialog';
import PageHeader from '@/components/ui/PageHeader';
import useToast from '@/components/ui/useToast';
import { api, errorText } from '@/lib/http';
import { workflowActions, workflowTriggers } from '@/shared/workflows';
import type { WorkflowAction, WorkflowTrigger } from '@/shared/workflows';
import { workspaceTimeZone } from '@/shared/workspace';
interface Rule {
  id: number;
  name: string;
  trigger_event: string;
  action_type: string;
  action_payload: string;
  is_active: number | boolean;
}
interface Activity {
  id: number;
  triggered_at: string;
  status: string;
  details: string;
  rule_name: string;
}
const blank = { name: '', trigger_event: 'TASK_CREATED', action_type: 'NOTIFY_ADMINS', action_payload: '' };
const examples = [
  { name: 'Start work on won tenders', trigger_event: 'TENDER_WON', action_type: 'CREATE_TASK', action_payload: 'Prepare the contract for {title}' },
  { name: 'Welcome new customers', trigger_event: 'CUSTOMER_ADDED', action_type: 'CREATE_TASK', action_payload: 'Send a welcome message to {title}' },
  { name: 'Tell admins about payments', trigger_event: 'INVOICE_PAID', action_type: 'NOTIFY_ADMINS', action_payload: '{person} paid {title} ({details})' }
];
export default function WorkflowsPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const [removing, setRemoving] = useState<Rule | null>(null);
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const { show, toast } = useToast();
  const load = useCallback(async () => {
    setError('');
    try {
      const [nextRules, nextActivity] = await Promise.all([api<Rule[]>('/api/automations'), api<Activity[]>('/api/automations/activity')]);
      setRules(nextRules);
      setActivity(nextActivity);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);
  const open = (rule: Rule | 'new', values = blank) => {
    setForm(rule === 'new' ? values : { name: rule.name, trigger_event: rule.trigger_event in workflowTriggers ? rule.trigger_event : 'TASK_CREATED', action_type: rule.action_type in workflowActions ? rule.action_type : 'NOTIFY_ADMINS', action_payload: rule.action_payload || '' });
    setFormError('');
    setEditing(rule);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      if (editing === 'new') await api('/api/automations', 'POST', { ...form, is_active: 1 });else if (editing) await api(`/api/automations/${editing.id}`, 'PATCH', form);
      show(editing === 'new' ? 'Workflow is on.' : 'Workflow saved.');
      setEditing(null);
      await load();
    } catch (failure) {
      setFormError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (rule: Rule) => {
    try {
      const saved = await api<Rule>(`/api/automations/${rule.id}`, 'PATCH', { is_active: Number(rule.is_active) ? 0 : 1 });
      setRules(previous => previous.map(item => item.id === saved.id ? saved : item));
    } catch (failure) {
      show(errorText(failure));
    }
  };
  const remove = async () => {
    try {
      await api(`/api/automations/${removing!.id}`, 'DELETE');
      setRemoving(null);
      show('Workflow deleted.');
      await load();
    } catch (failure) {
      setFormError(errorText(failure));
    }
  };
  return <><AppHeader /><div className="scroll"><div className="narrow-page">
    <PageHeader title="Workflows" description="When something happens, the workspace does the next step for you."><button className="btn btn-primary" onClick={() => open('new')}><Plus size={16} />New workflow</button></PageHeader>
    {error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}
    {loading ? <div className="empty-state">Loading workflows…</div> : rules.length ? <ul className="rule-list">{rules.map(rule => {
        const active = Boolean(Number(rule.is_active));
        return <li key={rule.id}><button role="switch" aria-checked={active} aria-label={`${rule.name}: ${active ? 'on' : 'off'}`} className="switch-button" onClick={() => toggle(rule)} /><div><strong>{rule.name}</strong><p>When <em>{(workflowTriggers[rule.trigger_event as WorkflowTrigger] || 'an unsupported event').replace(/^./, letter => letter.toLowerCase())}</em>, {(workflowActions[rule.action_type as WorkflowAction] || 'an unsupported action').replace(/^./, letter => letter.toLowerCase())}{rule.action_payload && <>: “{rule.action_payload}”</>}</p></div><button className="icon-button" onClick={() => open(rule)} aria-label={`Edit ${rule.name}`}><Pencil size={16} /></button><button className="icon-button" onClick={() => {
            setFormError('');
            setRemoving(rule);
          }} aria-label={`Delete ${rule.name}`}><Trash2 size={16} /></button></li>;
      })}</ul> : !error && <div className="overview-panel empty-state"><Workflow size={30} /><strong>No workflows yet</strong><p>Start with one of these and change it to fit.</p><div className="chat-prompts">{examples.map(example => <button key={example.name} onClick={() => open('new', example)}>{example.name}</button>)}</div></div>}
    {activity.length > 0 && <section className="overview-panel activity-panel"><div className="panel-heading"><h2>Recent activity</h2></div><ul>{activity.map(entry => <li key={entry.id}><span className={`status-pill ${entry.status === 'SUCCESS' ? 'positive' : 'negative'}`}>{entry.status === 'SUCCESS' ? 'Done' : 'Failed'}</span><div><strong>{entry.rule_name || 'Deleted workflow'}</strong><small>{entry.details}</small></div><time>{new Date(/Z$|[+-]\d\d:?\d\d$/.test(entry.triggered_at) ? entry.triggered_at : `${entry.triggered_at.replace(' ', 'T')}Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: workspaceTimeZone() })}</time></li>)}</ul></section>}
  </div></div>
  {editing && <Dialog title={editing === 'new' ? 'New workflow' : 'Edit workflow'} onClose={() => setEditing(null)}><form onSubmit={submit}>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="form-grid">
    <label className="form-field full">Name<input required maxLength={150} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="What does this do?" /></label>
    <label className="form-field">When<select value={form.trigger_event} onChange={event => setForm({ ...form, trigger_event: event.target.value })}>{Object.entries(workflowTriggers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label className="form-field">Then<select value={form.action_type} onChange={event => setForm({ ...form, action_type: event.target.value })}>{Object.entries(workflowActions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label className="form-field full">Message or task title<input maxLength={500} value={form.action_payload} onChange={event => setForm({ ...form, action_payload: event.target.value })} placeholder="Follow up on {title}" /><small>{'Use {title}, {person} and {details} to include information from the record.'}</small></label>
  </div><div className="dialog-footer"><button type="button" className="btn btn-sec" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Turn on workflow' : 'Save changes'}</button></div></form></Dialog>}
  {removing && <Dialog title={`Delete “${removing.name}”?`} onClose={() => setRemoving(null)}>{formError && <div className="form-error" role="alert">{formError}</div>}<p className="dialog-note">The rule and its activity history will be removed. Records it already created stay.</p><div className="dialog-footer"><button className="btn btn-sec" onClick={() => setRemoving(null)}>Keep it</button><button className="btn btn-danger" onClick={remove}>Delete workflow</button></div></Dialog>}
  {toast}</>;
}
