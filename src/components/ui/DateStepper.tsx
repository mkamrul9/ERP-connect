'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { workspaceDate } from '@/shared/workspace';
const shift = (value: string, days: number) => {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Moves one day at a time, with a date field for longer jumps. */
export default function DateStepper({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const today = workspaceDate();
  return <div className="date-stepper"><button type="button" className="icon-button" onClick={() => onChange(shift(value, -1))} aria-label="Previous day"><ChevronLeft size={18} /></button><input type="date" aria-label="Date" value={value} onChange={event => event.target.value && onChange(event.target.value)} /><button type="button" className="icon-button" onClick={() => onChange(shift(value, 1))} aria-label="Next day"><ChevronRight size={18} /></button>{value !== today && <button type="button" className="btn-text" onClick={() => onChange(today)}>Today</button>}</div>;
}
