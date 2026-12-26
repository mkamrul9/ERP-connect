'use client';

import { useCallback, useEffect, useState } from 'react';
import { Laptop, LogIn, LogOut, Plus } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import PageHeader from '@/components/ui/PageHeader';
import useToast from '@/components/ui/useToast';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { workspaceDate } from '@/shared/workspace';
import { clock, workDays } from './attendance.utils';
import type { AttendanceRecord, LeaveRequest } from './attendance.utils';
import DayView from './DayView';
import LaptopSetup from './LaptopSetup';
import LeaveView from './LeaveView';
import MonthView from './MonthView';
export interface Person {
  id: number;
  name: string;
  job_title?: string | null;
}
type Tab = 'att' | 'report' | 'leave';
export default function PeoplePage() {
  const { user } = useAuth();
  const admin = user?.role === 'Admin';
  const [tab, setTab] = useState<Tab>(admin ? 'att' : 'report');
  const [people, setPeople] = useState<Person[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [mine, setMine] = useState<AttendanceRecord[]>([]);
  const [personId, setPersonId] = useState(user?.id || 0);
  const [creating, setCreating] = useState(false);
  const [setup, setSetup] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [changes, setChanges] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { show, toast } = useToast();
  useCreateShortcut(setCreating);
  const load = useCallback(async () => {
    try {
      const [members, requests, today] = await Promise.all([api<Person[]>('/api/members'), api<LeaveRequest[]>('/api/leaves'), api<AttendanceRecord[]>(`/api/attendance?date=${workspaceDate()}`)]);
      setPeople(members);
      setLeaves(requests);
      setMine(today.filter(record => record.member_id === user?.id));
      setLoaded(true);
      setError('');
    } catch (failure) {
      setError(errorText(failure));
    }
  }, [user?.id]);
  useEffect(() => {
    const wanted = new URL(window.location.href).searchParams.get('tab');
    if (wanted === 'leave' || wanted === 'leaves') setTab('leave');else if (wanted === 'report') setTab('report');
    void load();
  }, [load]);
  useEffect(() => {
    // While the page is open on the office network, attendance records itself.
    const beat = () => api('/api/attendance/wifi-heartbeat', 'POST').then(result => {
      setAutomatic(result.is_auto_enabled !== false);
      if (!result.auto_checked_in) return;
      show('You were checked in on the office network.');
      setChanges(value => value + 1);
      void load();
    }).catch(() => {/* Checking in by hand still works. */});
    void beat();
    const timer = setInterval(beat, 60000);
    return () => clearInterval(timer);
  }, [load, show]);
  const choose = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, '', `?tab=${next}`);
  };
  const day = workDays(mine).get(`${user?.id}|${workspaceDate()}`);
  const mark = async (action: 'IN' | 'OUT') => {
    setBusy(true);
    try {
      await api('/api/attendance', 'POST', { member_id: user?.id, action_type: action });
      show(action === 'IN' ? 'You’re checked in.' : 'You’re checked out.');
      await load();
      setChanges(value => value + 1);
    } catch (failure) {
      show(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const waiting = leaves.filter(request => request.status === 'PENDING').length;
  const tabs: [Tab, string][] = [...(admin ? [['att', 'Day'] as [Tab, string]] : []), ['report', 'Month'], ['leave', 'Time off']];
  return <><AppHeader /><div className="scroll"><div className="overview-content">
    <PageHeader title="People & attendance" description={!loaded ? 'Checking today…' : day?.departure ? `You worked ${clock(day.arrival)} to ${clock(day.departure)} today.` : day?.arrival ? `You checked in at ${clock(day.arrival)}.` : 'You haven’t checked in today.'}>
      {!loaded ? null : !day?.arrival ? <button className="btn btn-primary" disabled={busy} onClick={() => mark('IN')}><LogIn size={16} />Check in</button> : !day.departure && <button className="btn btn-sec" disabled={busy} onClick={() => mark('OUT')}><LogOut size={16} />Check out</button>}
    </PageHeader>
    {error && <div className="form-error" role="alert">{error} <button className="btn-text" onClick={load}>Try again</button></div>}
    <div className="view-bar no-print"><div className="segmented" role="group" aria-label="View">{tabs.map(([key, label]) => <button key={key} aria-pressed={tab === key} onClick={() => choose(key)}>{label}{key === 'leave' && waiting > 0 && <span className="tab-count">{waiting}</span>}</button>)}</div>{tab === 'leave' ? <button className="btn btn-sec" onClick={() => setCreating(true)}><Plus size={16} />Request time off</button> : automatic && <button className="btn-text" onClick={() => setSetup(true)}><Laptop size={16} />Set up my laptop</button>}</div>
    {tab === 'att' && admin && loaded && <DayView key={changes} people={people} leaves={leaves} notify={show} onOpenPerson={id => {
          setPersonId(id);
          choose('report');
        }} />}
    {tab === 'report' && personId > 0 && <MonthView key={changes} people={people} leaves={leaves} personId={personId} onPerson={setPersonId} admin={admin} />}
    {tab === 'leave' && <LeaveView people={people} leaves={leaves} creating={creating} onCreate={setCreating} onChanged={load} notify={show} />}
  </div></div>{setup && <LaptopSetup onClose={() => setSetup(false)} notify={show} />}{toast}</>;
}
