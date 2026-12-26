'use client';

import { workspaceCurrency } from '@/shared/workspace';
import type { TenderForm } from '@/features/tenders/tender.types';
import type { Tender } from '@/features/tenders/tender.types';
import { DownloadCloud } from 'lucide-react';
import { Label } from '@/features/tenders/components/Label';
import { fieldEditStyle, fieldValueStyle, STATUS_LABELS } from '@/features/tenders/tender.constants';
import { fmtDate, fmtDeadline } from '@/features/tenders/tender.utils';
import { ReminderBoxes } from '@/features/tenders/components/ReminderBoxes';
export function TenderFields({
  form,
  editMode,
  onChange,
  viewSource
}: {
  form: TenderForm;
  editMode: boolean;
  onChange: (field: keyof TenderForm, val: string) => void;
  viewSource?: Tender | undefined;
}) {
  const v = viewSource;
  return <div style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  }}>
      <div>
        <Label>Tender Title</Label>
        {editMode ? <input aria-label="Title" autoFocus type="text" value={form.title} onChange={e => onChange('title', e.target.value)} style={{
        ...fieldEditStyle,
        fontWeight: 600
      }} /> : <div style={{
        ...fieldValueStyle,
        fontWeight: 600,
        fontSize: 'var(--ui-text)'
      }}>{v?.title || '—'}</div>}
      </div>

      <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 8
    }}>
        <div>
          <Label>Organization</Label>
          {editMode ? <input aria-label="Organization" type="text" value={form.organization} onChange={e => onChange('organization', e.target.value)} style={fieldEditStyle} /> : <div style={fieldValueStyle}>{v?.organization || '—'}</div>}
        </div>
        <div>
          <Label>Sector</Label>
          {editMode ? <select aria-label="Tender type" value={form.tender_type} onChange={e => onChange('tender_type', e.target.value)} style={{
          ...fieldEditStyle,
          cursor: 'pointer'
        }}>
              <option value="GOVT">Govt</option>
              <option value="PRIVATE">Private</option>
            </select> : <div style={fieldValueStyle}>{v?.tender_type === 'GOVT' ? 'Govt' : 'Private'}</div>}
        </div>
        <div>
          <Label>Published Date</Label>
          {editMode ? <input aria-label="Published date" type="date" value={form.published_date} onChange={e => onChange('published_date', e.target.value)} style={{
          ...fieldEditStyle
        }} /> : <div style={fieldValueStyle}>{fmtDate(v?.published_date)}</div>}
        </div>
        <div>
          <Label>Closing Date & Time</Label>
          {editMode ? <input aria-label="Submission deadline" type="datetime-local" value={form.submission_deadline} onClick={e => {
          try {
            (e.target as HTMLInputElement).showPicker?.();
          } catch {}
        }} onChange={e => onChange('submission_deadline', e.target.value)} style={{
          ...fieldEditStyle
        }} /> : <div style={fieldValueStyle}>{v?.submission_deadline ? fmtDeadline(v.submission_deadline) : '—'}</div>}
        </div>
        <div>
          <Label>Estimated value ({workspaceCurrency()})</Label>
          {editMode ? <input aria-label="Estimated value" type="number" min={0} value={form.estimated_value} onChange={e => onChange('estimated_value', e.target.value)} style={fieldEditStyle} placeholder="0" /> : <div style={fieldValueStyle}>৳ {Number(v?.estimated_value || 0).toLocaleString('en-BD')}</div>}
        </div>
        <div>
          <Label>Status</Label>
          {editMode ? <select aria-label="Status" value={form.status} onChange={e => onChange('status', e.target.value)} style={{
          ...fieldEditStyle,
          cursor: 'pointer'
        }}>
              {Object.entries(STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>
                  {l}
                </option>)}
            </select> : <div style={fieldValueStyle}>{STATUS_LABELS[v?.status || ''] || v?.status || '—'}</div>}
        </div>
      </div>

      <div>
        <Label optional>Documents URL</Label>
        {editMode ? <input aria-label="Document URL" type="url" value={form.documents_url} onChange={e => onChange('documents_url', e.target.value)} style={fieldEditStyle} placeholder="https://..." /> : v?.documents_url ? <a href={v.documents_url} target="_blank" rel="noreferrer" style={{
        color: 'var(--text)',
        fontSize: 'var(--ui-label)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        wordBreak: 'break-all',
        textDecoration: 'underline'
      }}>
            <DownloadCloud size={12} /> Open documents
          </a> : <div style={fieldValueStyle}>—</div>}
      </div>

      <div>
        <Label optional>Notes</Label>
        {editMode ? <textarea aria-label="Notes" value={form.notes} onChange={e => onChange('notes', e.target.value)} rows={2} style={{
        ...fieldEditStyle,
        resize: 'none'
      }} placeholder="Additional notes..." /> : <div style={{
        ...fieldValueStyle,
        whiteSpace: 'pre-wrap'
      }}>{v?.notes || '—'}</div>}
      </div>

      <ReminderBoxes form={form} editMode={editMode} onChange={onChange} />
    </div>;
}
