'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUp, CalendarDays, Check, CheckCheck, ChevronRight, LogIn, LogOut, Plus, Sparkles, Wallet } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AppHeader from '@/components/layout/AppHeader';
import Avatar from '@/components/ui/Avatar';
import useToast from '@/components/ui/useToast';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import type { BriefItem } from '@/shared/assistant';
import { balanceDue, invoiceState } from '@/shared/invoices';
import type { Invoice } from '@/shared/invoices';
import { formatMoney, workspaceDate, workspaceTimeZone } from '@/shared/workspace';
interface Task {
  id: number;
  title: string;
  status: string;
  assignee_name?: string;
  assigned_name?: string;
  assigned_to_name?: string;
  member_name?: string;
}
interface Attendance {
  member_id: number;
  action_type: string;
  timestamp: string;
}
interface Meeting {
  id: number;
  title: string;
  contact_name: string;
  scheduled_at: string;
}
const dateTime = (value: string) => new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
const local = (date: Date, options: Intl.DateTimeFormatOptions, language = 'en-GB') => date.toLocaleString(language, { ...options, timeZone: workspaceTimeZone() });
const clock = (date: Date) => local(date, { hour: 'numeric', minute: '2-digit' }, 'en-US');
const taskStatus: Record<string, [string, string]> = { DONE: ['Done', 'positive'], WIP: ['In progress', 'warning'], PENDING: ['To do', ''] };
export default function OverviewPage() {
  const { user } = useAuth();
  const router = useRouter();
  const admin = user?.role === 'Admin';
  const [brief, setBrief] = useState<BriefItem[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [expenses, setExpenses] = useState<{ amount: number; expense_date: string }[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [members, setMembers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState('');
  const [now, setNow] = useState(() => new Date());
  const { show, toast } = useToast();
  const load = useCallback(async () => {
    const today = workspaceDate();
    setError('');
    const jobs = [api('/api/assistant/brief').then(setBrief), api(`/api/tasks?date=${today}`).then(setTasks), api(`/api/attendance?date=${today}`).then(setAttendance)];
    if (admin) jobs.push(api(`/api/expenses?month=${today.slice(0, 7)}`).then(setExpenses), api('/api/invoices').then(setInvoices), api('/api/meetings').then(setMeetings), api('/api/members').then(rows => setMembers(rows.length)));
    const failed = (await Promise.allSettled(jobs)).find(result => result.status === 'rejected');
    if (failed) setError(errorText((failed as PromiseRejectedResult).reason));
    setLoading(false);
  }, [admin]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => setNow(new Date()), 30000);
    // Someone returning to an open tab should see today's state.
    const visible = () => document.hidden || void load();
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [load]);
  const today = workspaceDate(now);
  const spent = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const chart = useMemo(() => {
    const totals = new Map<string, number>();
    for (const expense of expenses) totals.set(expense.expense_date, (totals.get(expense.expense_date) || 0) + Number(expense.amount));
    const days = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
    return Array.from({ length: days }, (_, index) => ({ day: index + 1, amount: totals.get(`${today.slice(0, 8)}${String(index + 1).padStart(2, '0')}`) || 0 }));
  }, [expenses, today]);
  const mine = attendance.filter(record => record.member_id === user?.id);
  const arrival = mine.find(record => record.action_type === 'IN');
  const departure = mine.find(record => record.action_type === 'OUT');
  const present = new Set(attendance.filter(record => record.action_type === 'IN').map(record => record.member_id)).size;
  const open = tasks.filter(task => task.status !== 'DONE');
  const unpaid = invoices.filter(invoice => invoice.kind === 'INVOICE' && ['SENT', 'PARTIAL', 'OVERDUE'].includes(invoiceState(invoice, today)));
  const upcoming = meetings.map(meeting => ({ ...meeting, at: dateTime(meeting.scheduled_at) })).filter(meeting => meeting.at >= now).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 4);
  const record = async (action: 'IN' | 'OUT') => {
    setBusy(true);
    try {
      await api('/api/attendance', 'POST', { member_id: user?.id, action_type: action });
      show(action === 'IN' ? 'You’re checked in.' : 'You’re checked out.');
      await load();
    } catch (failure) {
      show(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (question.trim()) router.push(`/assistant?ask=${encodeURIComponent(question.trim())}`);
  };
  const hour = Number(local(now, { hour: '2-digit', hour12: false }).slice(0, 2)) % 24;
  const greeting = hour < 5 ? 'Hello' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const metrics = [
    { label: 'Owed to you', value: formatMoney(unpaid.reduce((sum, invoice) => sum + balanceDue(invoice), 0)), detail: `${unpaid.length} unpaid ${unpaid.length === 1 ? 'invoice' : 'invoices'}`, href: '/invoices?view=UNPAID' },
    { label: 'Spent this month', value: formatMoney(spent), detail: `${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'}`, href: '/accounts' },
    { label: 'Open tasks', value: open.length, detail: `${tasks.length - open.length} done today`, href: '/dashboard' },
    { label: 'Checked in', value: `${present} of ${members}`, detail: 'people today', href: '/hr' }
  ];
  return <><AppHeader /><div className="scroll"><div className="overview-content">
    <div className="page-intro"><div><h1>{greeting}, {user?.name.split(' ')[0]}</h1><p>{local(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div>
    {error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}
    <div className="today-grid">
      <section className="overview-panel brief"><div className="panel-heading"><h2>Needs attention</h2></div>
        {!brief ? <div className="empty-state">{loading ? 'Checking today…' : 'The daily brief is unavailable.'}</div> : brief.length ? <ul>{brief.map(item => <li key={item.key}><Link href={item.href}><span className={`brief-mark is-${item.tone}`} aria-hidden="true" /><span><strong>{item.title}</strong><small>{item.detail}</small></span><ChevronRight size={17} /></Link></li>)}</ul> : <div className="empty-state"><CheckCheck size={28} /><strong>Nothing is waiting on you</strong><p>Overdue work, approvals and payments will show up here.</p></div>}
        <form className="brief-ask" onSubmit={ask}><Sparkles size={17} /><input aria-label="Ask the assistant" placeholder={admin ? 'Ask, or say “add a task for…”' : 'Ask about your work'} value={question} onChange={event => setQuestion(event.target.value)} /><button className="chat-send" disabled={!question.trim()} aria-label="Ask"><ArrowUp size={17} /></button></form>
      </section>
      <section className="overview-panel attendance-card"><h2>Your attendance</h2><p className="attendance-clock">{local(now, { hour: '2-digit', minute: '2-digit' })}</p><p className="attendance-date">{departure ? `Checked in ${clock(dateTime(arrival?.timestamp || departure.timestamp))}, out ${clock(dateTime(departure.timestamp))}` : arrival ? `Checked in at ${clock(dateTime(arrival.timestamp))}` : 'You haven’t checked in today'}</p>
        {departure ? <Link className="btn btn-sec" href="/hr">See this month</Link> : arrival ? <button className="btn btn-sec" disabled={busy} onClick={() => record('OUT')}><LogOut size={17} />Check out</button> : <button className="btn btn-primary" disabled={loading || busy} onClick={() => record('IN')}><LogIn size={17} />Check in</button>}</section>
    </div>
    {admin && <div className="overview-kpis">{metrics.map(metric => <Link href={metric.href} key={metric.label} className="metric-card"><span className="metric-top">{metric.label}</span><span className="metric-value">{loading ? '—' : metric.value}</span><span className="metric-bottom">{metric.detail}</span></Link>)}</div>}
    <div className={admin ? 'overview-grid' : ''}>
      <section className="overview-panel"><div className="panel-heading"><h2>{admin ? 'Today’s tasks' : 'Your tasks today'}</h2><Link href="/dashboard" className="btn-text">All tasks</Link></div>
        {loading ? <div className="empty-state">Loading tasks…</div> : tasks.length ? <ul className="task-lines">{[...open, ...tasks.filter(task => task.status === 'DONE')].slice(0, 7).map(task => {
            const assignee = task.assignee_name || task.assigned_name || task.assigned_to_name || task.member_name;
            const [label, tone] = taskStatus[task.status] || taskStatus.PENDING!;
            return <li key={task.id} className={task.status === 'DONE' ? 'is-done' : ''}><Link href={`/dashboard?record=${task.id}`}><span className="task-checkbox">{task.status === 'DONE' && <Check size={12} />}</span><span className="task-line-title">{task.title}</span>{admin && <span className="task-person"><Avatar name={assignee} size={24} /><span>{assignee || 'Unassigned'}</span></span>}<span className={`status-pill ${tone}`}>{label}</span></Link></li>;
          })}</ul> : <div className="empty-state"><CheckCheck size={28} /><strong>No tasks for today</strong><p>Add what needs doing so nothing is forgotten.</p><Link href="/dashboard?create=1" className="btn btn-sec"><Plus size={16} />Add a task</Link></div>}</section>
      {admin && <div className="overview-aside">
        <section className="overview-panel"><div className="panel-heading"><h2>Next meetings</h2><Link href="/meetings" className="btn-text">Calendar</Link></div>{upcoming.length ? <ul className="meeting-list">{upcoming.map(meeting => <li key={meeting.id}><Link className="meeting-item" href={`/meetings?record=${meeting.id}`}><span className="meeting-date"><span>{local(meeting.at, { month: 'short' })}</span><strong>{local(meeting.at, { day: 'numeric' })}</strong></span><span className="meeting-info"><strong>{meeting.title}</strong><small>{clock(meeting.at)}{meeting.contact_name && ` · ${meeting.contact_name}`}</small></span></Link></li>)}</ul> : <div className="empty-state"><CalendarDays size={26} /><strong>No meetings ahead</strong><Link href="/meetings?create=1" className="btn-text">Schedule one</Link></div>}</section>
        <section className="overview-panel"><div className="panel-heading"><h2>Spending in {local(now, { month: 'long' })}</h2><Link href="/accounts" className="btn-text">Expenses</Link></div>{expenses.length ? <div className="overview-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{ top: 8, left: 0, bottom: 0, right: 12 }}><CartesianGrid vertical={false} stroke="var(--border-subtle)" /><XAxis dataKey="day" axisLine={false} tickLine={false} minTickGap={24} tick={{ fill: 'var(--muted)', fontSize: 12 }} dy={6} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} tickFormatter={value => value >= 1000 ? `${value / 1000}k` : String(value)} width={42} /><Tooltip formatter={value => [formatMoney(Number(value)), 'Spent']} labelFormatter={value => `${value} ${local(now, { month: 'long' })}`} contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13 }} /><Area type="linear" dataKey="amount" stroke="var(--primary)" strokeWidth={2} fill="var(--primary)" fillOpacity={0.12} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div> : <div className="empty-state"><Wallet size={26} /><strong>Nothing recorded yet</strong><Link href="/accounts?create=1" className="btn-text">Record an expense</Link></div>}</section>
      </div>}
    </div>
  </div></div>{toast}</>;
}
