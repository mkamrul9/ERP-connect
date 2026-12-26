'use client';

import type { CredentialForm } from '@/features/credentials/credential.types';
import type { Credential } from '@/features/credentials/credential.types';
import { FieldLabel } from '@/features/credentials/components/FieldLabel';
import { fieldEditStyle, fieldValueStyle } from '@/features/credentials/credential.constants';
import { fmtDate } from '@/features/credentials/credential.utils';
import { ReminderBoxes } from '@/features/credentials/components/ReminderBoxes';
export function CredentialFields({
  form,
  editMode,
  onChange,
  viewSource
}: {
  form: CredentialForm;
  editMode: boolean;
  onChange: (field: keyof CredentialForm, val: string) => void;
  viewSource?: Credential | undefined;
}) {
  const v = viewSource;
  return <div style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  }}>
      <div>
        <FieldLabel>Activity Name</FieldLabel>
        {editMode ? <input aria-label="Credential name" autoFocus type="text" value={form.name} onChange={e => onChange('name', e.target.value)} style={{
        ...fieldEditStyle,
        fontWeight: 600
      }} placeholder="e.g. Gmail Admin" /> : <div style={{
        ...fieldValueStyle,
        fontWeight: 600,
        fontSize: 'var(--ui-text)',
        paddingRight: 90
      }}>{v?.name || '—'}</div>}
      </div>

      <div>
        <FieldLabel>User Name / Email</FieldLabel>
        {editMode ? <input aria-label="Username" type="text" value={form.username} onChange={e => onChange('username', e.target.value)} style={fieldEditStyle} placeholder="user@domain.com" /> : <div style={fieldValueStyle}>{v?.username || '—'}</div>}
      </div>

      <div>
        <FieldLabel optional>URL</FieldLabel>
        {editMode ? <input aria-label="Website URL" type="url" value={form.url} onChange={e => onChange('url', e.target.value)} style={fieldEditStyle} placeholder="https://..." /> : v?.url ? <a href={v.url} target="_blank" rel="noreferrer" style={{
        color: 'var(--text)',
        fontSize: 'var(--ui-label)',
        textDecoration: 'underline',
        wordBreak: 'break-all'
      }}>
            {v.url}
          </a> : <div style={fieldValueStyle}>—</div>}
      </div>

      <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 8
    }}>
        <div>
          <FieldLabel>Expiry</FieldLabel>
          {editMode ? <input aria-label="Expiry date" type="date" value={form.expiry_date} onChange={e => onChange('expiry_date', e.target.value)} style={{
          ...fieldEditStyle
        }} /> : <div style={fieldValueStyle}>{fmtDate(v?.expiry_date)}</div>}
        </div>
        <div>
          <FieldLabel optional>Last Changed</FieldLabel>
          {editMode ? <input aria-label="Last changed date" type="date" value={form.last_changed_date} onChange={e => onChange('last_changed_date', e.target.value)} style={{
          ...fieldEditStyle
        }} /> : <div style={fieldValueStyle}>{fmtDate(v?.last_changed_date)}</div>}
        </div>
      </div>

      <ReminderBoxes form={form} editMode={editMode} onChange={onChange} />
    </div>;
}
