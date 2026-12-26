'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ListTodo, Plus, Search } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import Avatar from '@/components/ui/Avatar';
import DateStepper from '@/components/ui/DateStepper';
import PageHeader from '@/components/ui/PageHeader';
import Pagination from '@/components/ui/Pagination';
import useToast from '@/components/ui/useToast';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import useRecordShortcut from '@/hooks/useRecordShortcut';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { formatDateTime, workspaceDate, workspaceInstant } from '@/shared/workspace';
import { ACTION_MAP } from './task.constants';
import type { Member, Task } from './task.types';
import TaskDialog from './TaskDialog';
const views = { OPEN: 'Open', OVERDUE: 'Overdue', DONE: 'Done', ALL: 'All', ARCHIVED: 'Archived' };
type View = keyof typeof views;
const PAGE_SIZE = 25;
const due = (task: Task) => task.deadline ? workspaceInstant(task.deadline).getTime() || Infinity : Infinity;
const isOverdue = (task: Task) => task.status !== 'DONE' && due(task) < Date.now();
const weight = { RED: 0, ORANGE: 1, GREEN: 2 };
export default function TasksPage() {
  const { user } = useAuth();
  const admin = user?.role === 'Admin';
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [date, setDate] = useState(workspaceDate);
  const [view, setView] = useState<View>('OPEN');
  const [person, setPerson] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quick, setQuick] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const { show, toast } = useToast();
  useCreateShortcut(setCreating);
  useRecordShortcut(tasks, setEditing);
  useEffect(() => {
    const params = new URL(window.location.href).searchParams;
    const wantedDate = params.get('date');
    if (wantedDate && /^\d{4}-\d{2}-\d{2}$/.test(wantedDate)) setDate(wantedDate);
    const wantedView = params.get('view')?.toUpperCase();
    if (wantedView && wantedView in views) setView(wantedView as View);else if (params.has('record')) setView('ALL');
    api<Member[]>('/api/members').then(setMembers).catch(() => {/* Tasks still show their assignee. */});
  }, []);
  const archived = view === 'ARCHIVED';
  const load = useCallback(async () => {
    try {
      setTasks(await api<Task[]>(`/api/tasks?date=${date}${archived ? '&archived=true' : ''}`));
      setError('');
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  }, [date, archived]);
  useEffect(() => void load(), [load]);
  useEffect(() => setPage(1), [date, view, person, query]);
  const counts = useMemo(() => ({ OPEN: tasks.filter(task => task.status !== 'DONE').length, OVERDUE: tasks.filter(isOverdue).length, DONE: tasks.filter(task => task.status === 'DONE').length, ALL: tasks.length, ARCHIVED: tasks.length }), [tasks]);
  const rows = tasks.filter(task => (view === 'OPEN' ? task.status !== 'DONE' : view === 'DONE' ? task.status === 'DONE' : view === 'OVERDUE' ? isOverdue(task) : true) && (!person || (person === 'none' ? !task.assigned_to : String(task.assigned_to) === person)) && `${task.title} ${task.description || ''} ${task.recipient || ''} ${task.assignee_name || ''}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => Number(a.status === 'DONE') - Number(b.status === 'DONE') || due(a) - due(b) || weight[a.priority || 'GREEN'] - weight[b.priority || 'GREEN'] || b.id - a.id);
  const current = Math.min(page, Math.ceil(rows.length / PAGE_SIZE) || 1);
  const setStatus = async (task: Task, status: Task['status']) => {
    const before = task.status;
    const apply = (value: Task['status']) => setTasks(previous => previous.map(item => item.id === task.id ? { ...item, status: value } : item));
    apply(status);
    try {
      await api(`/api/tasks/${task.id}`, 'PATCH', { status });
      if (status === 'DONE') show('Marked as done.');
    } catch (failure) {
      apply(before);
      show(errorText(failure));
    }
  };
  const quickAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!quick.trim()) return;
    setAdding(true);
    try {
      await api('/api/tasks', 'POST', { title: quick.trim(), task_date: date, assigned_to: user?.id, action_type: 'REMINDER' });
      setQuick('');
      if (view !== 'OPEN' && view !== 'ALL') setView('OPEN');else await load();
    } catch (failure) {
      show(errorText(failure));
    } finally {
      setAdding(false);
    }
  };
  const close = () => {
    setCreating(false);
    setEditing(null);
  };
  return <><AppHeader /><div className="scroll"><div className="overview-content">
    <PageHeader title="Tasks"><DateStepper value={date} onChange={setDate} /><button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} />Add task</button></PageHeader>
    {error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}
    <section className="overview-panel">
      <form className="quick-add" onSubmit={quickAdd}><Plus size={18} /><input aria-label="Quick add a task" placeholder="Add a task for yourself and press Enter" maxLength={300} value={quick} onChange={event => setQuick(event.target.value)} />{quick.trim() && <button className="btn btn-primary" disabled={adding}>Add</button>}</form>
      <div className="record-toolbar"><div className="filter-tabs">{(Object.keys(views) as View[]).filter(key => key !== 'ARCHIVED' || admin).map(key => <button key={key} className={view === key ? 'active' : ''} aria-pressed={view === key} onClick={() => setView(key)}>{views[key]}{!archived && key !== 'ARCHIVED' && counts[key] > 0 && <span className="tab-count">{counts[key]}</span>}</button>)}</div>
        <div className="toolbar-filters">{admin && <select className="list-select" aria-label="Filter by person" value={person} onChange={event => setPerson(event.target.value)}><option value="">Everyone</option><option value="none">Unassigned</option>{members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}<label className="filter-search"><Search size={16} /><input aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={event => setQuery(event.target.value)} /></label></div></div>
      {loading ? <div className="empty-state">Loading tasks…</div> : rows.length === 0 ? <div className="empty-state"><ListTodo size={28} /><strong>{query || person ? 'No tasks match' : view === 'OPEN' ? 'Everything is done' : view === 'OVERDUE' ? 'Nothing is overdue' : 'No tasks here'}</strong>{!query && !person && view === 'OPEN' && <p>Type above to add something for this day.</p>}</div> : <ul className="task-list">{rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(task => {
            const done = task.status === 'DONE';
            const mine = admin || task.assigned_to === user?.id;
            const type = ACTION_MAP[task.action_type];
            return <li key={task.id} className={done ? 'is-done' : ''}>
            <button className="task-check" role="checkbox" aria-checked={done} disabled={!mine || archived} onClick={() => setStatus(task, done ? 'PENDING' : 'DONE')} aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} as done`}>{done && <Check size={14} />}</button>
            <button className="task-open" onClick={() => setEditing(task)}><strong>{task.title}</strong><small>{type?.icon}{[type?.label, task.recipient].filter(Boolean).join(' · ')}</small></button>
            {task.priority !== 'GREEN' && !done && <span className={`status-pill ${task.priority === 'RED' ? 'negative' : 'warning'}`}>{task.priority === 'RED' ? 'Urgent' : 'High'}</span>}
            {task.status === 'WIP' && <span className="status-pill warning phone-only">In progress</span>}
            <span className={`task-due${isOverdue(task) ? ' is-late' : ''}`}>{task.deadline ? <>{isOverdue(task) && 'Overdue · '}{formatDateTime(task.deadline)}</> : 'No deadline'}</span>
            {admin && <span className="task-person"><Avatar name={task.assignee_name} size={26} /><span>{task.assignee_name || 'Unassigned'}</span></span>}
            <select className="status-select" data-status={task.status} aria-label={`Status of ${task.title}`} disabled={!mine || archived} value={task.status === 'DUE' ? 'WIP' : task.status} onChange={event => setStatus(task, event.target.value as Task['status'])}><option value="PENDING">To do</option><option value="WIP">In progress</option><option value="DONE">Done</option></select>
          </li>;
          })}</ul>}
      <Pagination currentPage={current} totalItems={rows.length} itemsPerPage={PAGE_SIZE} onPageChange={setPage} />
    </section>
  </div></div>
    {(creating || editing) && <TaskDialog key={editing?.id || 'new'} task={editing} members={members} date={date} onClose={close} onSaved={message => {
      close();
      show(message);
      void load();
    }} />}{toast}</>;
}
