import { isWeekendDay, workspaceDate, workspaceTimeZone } from '@/shared/workspace';
export interface AttendanceRecord {
  id: number;
  member_id: number;
  member_name?: string;
  action_type: 'IN' | 'OUT';
  timestamp: string;
}
export interface LeaveRequest {
  id: number;
  member_id: number;
  member_name?: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}
export interface WorkDay {
  arrival?: Date;
  departure?: Date;
}
export type DayState = 'present' | 'short' | 'open' | 'leave' | 'absent' | 'weekend' | 'none';
export const dayStateLabels: Record<DayState, string> = { present: 'Present', short: 'Under 4 hours', open: 'No check-out', leave: 'On leave', absent: 'Absent', weekend: 'Weekend', none: '' };
export const instant = (value: string) => new Date(/Z$|[+-]\d\d:?\d\d$/.test(value.slice(10)) ? value : `${value.trim().replace(' ', 'T')}Z`);
export const clock = (date?: Date) => date ? date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: workspaceTimeZone() }) : '—';

/** Groups check-ins and check-outs by "member|date". */
export function workDays(records: AttendanceRecord[]) {
  const days = new Map<string, WorkDay>();
  for (const record of records) {
    const at = instant(record.timestamp);
    const key = `${record.member_id}|${workspaceDate(at)}`;
    const day = days.get(key) || {};
    if (record.action_type === 'IN') day.arrival = at;else day.departure = at;
    days.set(key, day);
  }
  return days;
}

/** A day without a check-out counts only while it is still today. */
export function hoursWorked(day: WorkDay | undefined, isToday: boolean) {
  if (!day?.arrival) return 0;
  const end = day.departure || (isToday ? new Date() : null);
  return end ? Math.max(0, (end.getTime() - day.arrival.getTime()) / 3600000) : 0;
}
export const formatHours = (hours: number) => {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
};
export const leaveOn = (requests: LeaveRequest[], memberId: number, date: string) => requests.find(request => request.status === 'APPROVED' && Number(request.member_id) === memberId && request.start_date.slice(0, 10) <= date && request.end_date.slice(0, 10) >= date);
export const monthDates = (month: string) => {
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  return Array.from({ length: days }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
};
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export function dayState(date: string, day: WorkDay | undefined, onLeave: boolean): DayState {
  const today = workspaceDate();
  if (day?.arrival) {
    if (date === today && !day.departure) return 'present';
    if (!day.departure) return 'open';
    return hoursWorked(day, false) < 4 ? 'short' : 'present';
  }
  if (isWeekendDay(weekday(date))) return 'weekend';
  if (onLeave) return 'leave';
  return date < today ? 'absent' : 'none';
}
export const shiftMonth = (month: string, delta: number) => {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
};
export const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const leaveTypes: Record<string, string> = { ANNUAL: 'Annual', SICK: 'Sick', CASUAL: 'Casual', PERSONAL: 'Personal', EXAM: 'Exam or study', VACATION: 'Vacation' };
export const leaveLabel = (type: string) => leaveTypes[type.toUpperCase()] || type;
const shortDate = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const time = (value: string) => value.length > 11 ? value.slice(11, 16) : '';
/** 09:00 to 18:00 is how older requests stored a full day. */
export function isPartialDay(request: LeaveRequest) {
  const from = time(request.start_date);
  const to = time(request.end_date);
  return Boolean(from && to && !(from === '09:00' && ['09:00', '18:00'].includes(to)));
}
export function leavePeriod(request: LeaveRequest) {
  const start = shortDate(request.start_date);
  const end = shortDate(request.end_date);
  const range = start === end ? start : `${start} to ${end}`;
  return isPartialDay(request) ? `${range}, ${time(request.start_date)} to ${time(request.end_date)}` : range;
}
