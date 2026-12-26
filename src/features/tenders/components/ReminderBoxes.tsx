'use client';

import type { TenderForm } from '@/features/tenders/tender.types';
import { fieldLabelStyle, fieldEditStyle } from '@/features/tenders/tender.constants';
import { Label } from '@/features/tenders/components/Label';
export function ReminderBoxes({
  form,
  editMode,
  onChange
}: {
  form: TenderForm;
  editMode: boolean;
  onChange: (field: keyof TenderForm, val: string) => void;
}) {
  const box = (label: string, field: 'reminder_days' | 'reminder_hours' | 'reminder_minutes', placeholder: string) => <div style={{
    flex: 1
  }}>
      <div style={{
      ...fieldLabelStyle,
      marginBottom: 2
    }}>{label}</div>
      {editMode ? <input aria-label={`${label} reminder`} type="number" min={0} placeholder={placeholder} value={form[field]} onChange={e => onChange(field, e.target.value)} style={{
      ...fieldEditStyle,
      textAlign: 'center',
      padding: '5px 6px'
    }} /> : <div style={{
      background: 'var(--card)',
      border: '1px solid var(--border)',
      borderRadius: 7,
      padding: '5px 6px',
      textAlign: 'center',
      color: 'var(--text)',
      fontWeight: 600,
      fontSize: 'var(--ui-label)'
    }}>
          {form[field] || '—'}
        </div>}
    </div>;
  return <div style={{
    marginBottom: 0
  }}>
      <Label optional>Reminder</Label>
      <div style={{
      display: 'flex',
      gap: 8,
      marginTop: 2
    }}>
        {box('Day', 'reminder_days', '2')}
        {box('Hour', 'reminder_hours', '10')}
        {box('Minute', 'reminder_minutes', '30')}
      </div>
    </div>;
}
