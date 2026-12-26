'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { api, errorText } from '@/lib/http';
import { isWeekendDay, workspaceDate } from '@/shared/workspace';
import { clock, dayState, dayStateLabels, formatHours, hoursWorked, leaveOn, monthDates, monthName, shiftMonth, weekday, workDays } from './attendance.utils';
import type { AttendanceRecord, LeaveRequest } from './attendance.utils';
import type { Person } from './PeoplePage';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export default function MonthView({ people, leaves, personId, onPerson, admin }: { people: Person[]; leaves: LeaveRequest[]; personId: number; onPerson: (id: number) => void; admin: boolean }) {
  const [month, setMonth] = useState(() => workspaceDate().slice(0, 7));
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    api<AttendanceRecord[]>(`/api/attendance/monthly?member_id=${personId}&month=${month}`).then(rows => {
      if (!current) return;
      setRecords(rows);
      setError('');
    }).catch(failure => current && setError(errorText(failure)));
    return () => {
      current = false;
    };
  }, [personId, month]);
  const today = workspaceDate();
  const person = people.find(item => item.id === personId);
  const days = workDays(records);
  const dates = monthDates(month).map(date => {
    const day = days.get(`${personId}|${date}`);
    return { date, day, hours: hoursWorked(day, date === today), state: dayState(date, day, Boolean(leaveOn(leaves, personId, date))) };
  });
  const count = (...states: string[]) => dates.filter(item => states.includes(item.state)).length;
  const working = dates.filter(item => item.date <= today && !isWeekendDay(weekday(item.date))).length;
  const totals = [['Days present', count('present', 'short', 'open')], ['Working days so far', working], ['Hours', formatHours(dates.reduce((sum, item) => sum + item.hours, 0))], ['On leave', count('leave')], ['Absent', count('absent')]];
  const exportMonth = () => downloadCsv(dates.map(item => ({ date: item.date, status: dayStateLabels[item.state], arrival: item.day?.arrival ? clock(item.day.arrival) : '', departure: item.day?.departure ? clock(item.day.departure) : '', hours: item.hours ? item.hours.toFixed(2) : '' })), [{ key: 'date', label: 'Date' }, { key: 'status', label: 'Status' }, { key: 'arrival', label: 'In' }, { key: 'departure', label: 'Out' }, { key: 'hours', label: 'Hours' }], `attendance-${(person?.name || 'member').toLowerCase().replace(/\s+/g, '-')}-${month}.csv`);
  return <section className="overview-panel month-report"><div className="panel-heading"><h2>{person?.name || 'Attendance'}<span className="print-only"> · {monthName(month)}</span></h2><div className="toolbar-filters no-print">{admin && <select className="list-select" aria-label="Person" value={personId} onChange={event => onPerson(Number(event.target.value))}>{people.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}<div className="date-stepper"><button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={18} /></button><span>{monthName(month)}</span><button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight size={18} /></button></div></div></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <dl className="month-totals">{totals.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="month-grid">{weekdays.map(name => <span key={name} className="month-weekday" aria-hidden="true">{name}</span>)}{dates.map(({ date, day, state, hours }, index) => <div key={date} className={`month-day is-${state}${date === today ? ' is-today' : ''}`} style={index === 0 ? { gridColumnStart: weekday(date) + 1 } : undefined}><strong>{Number(date.slice(8))}</strong>{day?.arrival ? <span className="month-times">{clock(day.arrival)}{day.departure && ` – ${clock(day.departure)}`}</span> : null}<span className="month-state">{hours ? formatHours(hours) : state === 'weekend' ? '' : dayStateLabels[state]}</span></div>)}</div>
    <div className="form-actions no-print"><button className="btn btn-sec" onClick={exportMonth}><Download size={16} />Download CSV</button><button className="btn btn-sec" onClick={() => window.print()}><Printer size={16} />Print</button></div>
  </section>;
}
