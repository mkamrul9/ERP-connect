'use client';

import type { MeetingForm } from '@/features/meetings/meeting.types';
import type { Meeting } from '@/features/meetings/meeting.types';
import { FieldLabel } from '@/features/meetings/components/FieldLabel';
import { fieldEditStyle, fieldValueStyle } from '@/features/meetings/meeting.constants';
import { fmtDateTime } from '@/features/meetings/meeting.utils';
import { ReminderBoxes } from '@/features/meetings/components/ReminderBoxes';
export function MeetingFields({
  form,
  editMode,
  onChange,
  viewSource
}: {
  form: MeetingForm;
  editMode: boolean;
  onChange: (field: keyof MeetingForm, val: string) => void;
  viewSource?: Meeting | undefined;
}) {
  const v = viewSource;
  return <div style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  }}>
      <div>
        <FieldLabel>Meeting Title</FieldLabel>
        {editMode ? <input aria-label="Title" autoFocus type="text" value={form.title} onChange={e => onChange('title', e.target.value)} style={{
        ...fieldEditStyle,
        fontWeight: 600
      }} placeholder="e.g. Client Pitch" /> : <div style={{
        ...fieldValueStyle,
        fontWeight: 600,
        fontSize: 'var(--ui-text)',
        paddingRight: 90
      }}>{v?.title || '—'}</div>}
      </div>

      <div>
        <FieldLabel optional>With Whom</FieldLabel>
        {editMode ? <input aria-label="Contact person" type="text" value={form.contact_name} onChange={e => onChange('contact_name', e.target.value)} style={fieldEditStyle} placeholder="e.g. John Doe" /> : <div style={fieldValueStyle}>{v?.contact_name || '—'}</div>}
      </div>

      <div>
        <FieldLabel>Date & Time</FieldLabel>
        {editMode ? <input aria-label="Meeting date and time" type="datetime-local" value={form.scheduled_at} onClick={e => {
        try {
          (e.target as HTMLInputElement).showPicker?.();
        } catch {}
      }} onChange={e => onChange('scheduled_at', e.target.value)} style={{
        ...fieldEditStyle
      }} /> : <div style={fieldValueStyle}>{v?.scheduled_at ? fmtDateTime(v.scheduled_at) : '—'}</div>}
      </div>

      <ReminderBoxes form={form} editMode={editMode} onChange={onChange} />
    </div>;
}
