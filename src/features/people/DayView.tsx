'use client';

import { useCallback, useEffect, useState } from 'react';
import Avatar from '@/components/ui/Avatar';
import DateStepper from '@/components/ui/DateStepper';
import { api, errorText } from '@/lib/http';
import { workspaceDate } from '@/shared/workspace';
import { clock, dayState, dayStateLabels, formatHours, hoursWorked, leaveLabel, leaveOn, workDays } from './attendance.utils';
import type { AttendanceRecord, DayState, LeaveRequest } from './attendance.utils';
import type { Person } from './PeoplePage';
const tone: Record<DayState, string> = { present: 'positive', short: 'warning', open: 'warning', leave: 'neutral', absent: 'negative', weekend: '', none: '' };

/** Everyone's day at a glance, for administrators. */
export default function DayView({ people, leaves, notify, onOpenPerson }: { people: Person[]; leaves: LeaveRequest[]; notify: (text: string) => void; onOpenPerson: (id: number) => void }) {
  const [date, setDate] = useState(workspaceDate);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(0);
  const load = useCallback(() => api<AttendanceRecord[]>(`/api/attendance?date=${date}`).then(rows => {
    setRecords(rows);
    setError('');
  }).catch(failure => setError(errorText(failure))), [date]);
  useEffect(() => {
    void load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);
  const today = date === workspaceDate();
  const days = workDays(records);
  const mark = async (person: Person, action: 'IN' | 'OUT') => {
    setBusy(person.id);
    try {
      await api('/api/attendance', 'POST', { member_id: person.id, action_type: action });
      notify(`${person.name} checked ${action === 'IN' ? 'in' : 'out'}.`);
      await load();
    } catch (failure) {
      notify(errorText(failure));
    } finally {
      setBusy(0);
    }
  };
  const present = people.filter(person => days.get(`${person.id}|${date}`)?.arrival).length;
  return <section className="overview-panel"><div className="panel-heading"><h2>{present} of {people.length} checked in</h2><DateStepper value={date} onChange={setDate} /></div>{error && <div className="form-error" role="alert">{error}</div>}
    <div className="table-scroll"><table className="record-table"><thead><tr><th>Name</th><th>In</th><th>Out</th><th>Hours</th><th>Status</th>{today && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>{people.map(person => {
            const day = days.get(`${person.id}|${date}`);
            const leave = leaveOn(leaves, person.id, date);
            const state = dayState(date, day, Boolean(leave));
            return <tr key={person.id}><td><button className="record-open" onClick={() => onOpenPerson(person.id)}><Avatar name={person.name} size={34} /><span><strong>{person.name}</strong>{person.job_title && <small>{person.job_title}</small>}</span></button></td><td data-label="In">{clock(day?.arrival)}</td><td data-label="Out">{clock(day?.departure)}</td><td data-label="Hours">{day?.arrival ? formatHours(hoursWorked(day, today)) : '—'}</td><td data-label="Status"><span className={`status-pill ${tone[state]}`}>{state === 'leave' ? `${leaveLabel(leave!.leave_type)} leave` : dayStateLabels[state] || (today ? 'Not in yet' : 'No record')}</span></td>{today && <td className="row-end">{!day?.arrival ? <button className="btn btn-sec" disabled={busy === person.id} onClick={() => mark(person, 'IN')}>Check in</button> : !day.departure && <button className="btn btn-sec" disabled={busy === person.id} onClick={() => mark(person, 'OUT')}>Check out</button>}</td>}</tr>;
          })}</tbody></table></div></section>;
}
