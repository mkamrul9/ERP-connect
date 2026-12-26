'use client';

import type { ReactNode } from 'react';
import { checkedFetch as fetch } from '@/lib/http';
import PageHeader from '@/components/ui/PageHeader';
import BusinessRecordsTable from '@/components/data/BusinessRecordsTable';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import useRecordShortcut from '@/hooks/useRecordShortcut';
import useDialogFocus from '@/hooks/useDialogFocus';
import { useState, useEffect, useCallback } from 'react';
import { Trash2, Pencil, X, Plus } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import type { Tender, TenderForm } from '@/features/tenders/tender.types';
import { EMPTY_TENDER_FORM } from '@/features/tenders/tender.constants';
import { tenderToForm, buildPayload } from '@/features/tenders/tender.utils';
import { TenderFields } from '@/features/tenders/components/TenderFields';
export default function TendersPage() {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [selected, setSelected] = useState<Tender | null>(null);
  const [draft, setDraft] = useState<TenderForm>(EMPTY_TENDER_FORM);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  useCreateShortcut(setShowAdd);
  const [addForm, setAddForm] = useState<TenderForm>(EMPTY_TENDER_FORM);
  const [savingAdd, setSavingAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tender | null>(null);
  function showToast(m: string) {
    setToast(m);
    setTimeout(() => setToast(''), 2600);
  }
  const fetchTenders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tenders');
      const data = await res.json();
      setTenders(Array.isArray(data) ? data : []);
    } catch {
      showToast('Error loading tenders.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    fetchTenders();
  }, [fetchTenders]);
  useRecordShortcut(tenders, openDetail);
  function openDetail(t: Tender) {
    setSelected(t);
    setDraft(tenderToForm(t));
    setEditMode(false);
  }
  function closeDetail() {
    setSelected(null);
    setEditMode(false);
  }
  function handleDraftChange(field: keyof TenderForm, val: string) {
    setDraft(prev => ({
      ...prev,
      [field]: val
    }));
  }
  async function saveDraft() {
    if (!selected) return;
    if (!draft.title.trim() || !draft.submission_deadline) {
      showToast('Title and closing date are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/tenders/${selected.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildPayload(draft))
      });
      if (!res.ok) throw new Error('Failed');
      showToast('Tender updated.');
      setEditMode(false);
      await fetchTenders();
      const updated = await res.json();
      setSelected(updated);
      setDraft(tenderToForm(updated));
    } catch {
      showToast('Error saving tender.');
    } finally {
      setSaving(false);
    }
  }
  async function submitAdd() {
    if (!addForm.title.trim() || !addForm.submission_deadline) {
      showToast('Title and closing date are required.');
      return;
    }
    setSavingAdd(true);
    try {
      const res = await fetch('/api/tenders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildPayload(addForm))
      });
      if (!res.ok) throw new Error('Failed');
      showToast('Tender saved!');
      setShowAdd(false);
      setAddForm(EMPTY_TENDER_FORM);
      fetchTenders();
    } catch {
      showToast('Error saving tender.');
    } finally {
      setSavingAdd(false);
    }
  }
  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await fetch(`/api/tenders/${deleteTarget.id}`, {
        method: 'DELETE'
      });
      showToast('Tender deleted.');
      setDeleteTarget(null);
      closeDetail();
      fetchTenders();
    } catch {
      showToast('Error deleting.');
    }
  }
  const active = selected ? tenders.find(t => t.id === selected.id) || selected : null;
  useDialogFocus(!!selected || showAdd, () => {
    if (!saving && !savingAdd) {
      setSelected(null);
      setShowAdd(false);
    }
  });
  const PRIMARY_COLOR = 'var(--primary)';
  const PRIMARY_TINT = 'var(--primary-dim)';
  const PRIMARY_BACKGROUND = 'var(--primary)';
  const iconBtn = (onClick: () => void, children: React.ReactNode, color = PRIMARY_COLOR, bg = PRIMARY_TINT) => <button onClick={onClick} style={{
    background: bg,
    border: 'none',
    color,
    width: 34,
    height: 34,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  }}>
      {children}
    </button>;
  return <>
      <AppHeader />

      {toast && <div style={{
      position: 'fixed',
      bottom: 88,
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'var(--card)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '10px 20px',
      fontSize: 'var(--ui-label)',
      zIndex: 99999,
      color: 'var(--text)',
      whiteSpace: 'nowrap',
      boxShadow: '0 4px 20px rgba(0,0,0,.4)'
    }}>
          {toast}
        </div>}

      <div className="module-content" style={{
      padding: '14px 14px 100px',
      overflowY: 'auto',
      height: 'calc(100dvh - 56px)',
      boxSizing: 'border-box'
    }}>
        <PageHeader title="Tenders" description="Track bids, submissions, and deadlines."><button className="btn btn-primary" onClick={() => {
          setAddForm(EMPTY_TENDER_FORM);
          setShowAdd(true);
        }}><Plus size={14} />Add tender</button></PageHeader>

        {loading ? <div style={{
        textAlign: 'center',
        padding: 48,
        color: 'var(--text)',
        fontSize: 'var(--ui-label)',
        opacity: 0.6
      }}>Loading...</div> : <BusinessRecordsTable kind="tenders" records={tenders} onOpen={openDetail} />}
      </div>

      

      
      {active && <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 99999,
      background: 'rgba(0,0,0,0.7)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-end'
    }} onClick={closeDetail}>
          <div className="record-sheet" role="dialog" aria-modal="true" aria-label="Record details" style={{
        background: 'var(--card)',
        borderTop: '1px solid var(--border)',
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        padding: '14px 16px 16px',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: '100dvh',
        overflow: 'hidden'
      }} onClick={e => e.stopPropagation()}>
            
            <div style={{
          position: 'absolute',
          top: 10,
          right: 12,
          display: 'flex',
          gap: 8,
          zIndex: 2
        }}>
              {!editMode && iconBtn(() => setEditMode(true), <Pencil size={15} />)}
              {!editMode && iconBtn(() => {
            setDeleteTarget(active);
            closeDetail();
          }, <Trash2 size={15} />, '#ef4444', 'rgba(239,68,68,0.12)')}
              {iconBtn(closeDetail, <X size={16} />, 'var(--muted)', 'rgba(255,255,255,0.08)')}
            </div>

            <div style={{
          fontSize: 'var(--ui-small)',
          color: 'var(--text)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: 10,
          fontWeight: 600,
          paddingRight: 110,
          opacity: 0.7
        }}>
              {editMode ? 'Edit Tender Details' : 'Tender Details'}
            </div>

            <div style={{
          overflow: 'hidden'
        }}>
              <TenderFields form={draft} editMode={editMode} onChange={handleDraftChange} viewSource={editMode ? undefined : active} />
            </div>

            
            {editMode && <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          marginTop: 12
        }}>
                <button type="button" onClick={() => {
            setDraft(tenderToForm(active));
            setEditMode(false);
          }} style={{
            padding: '10px',
            borderRadius: 9,
            border: '1px solid var(--border)',
            background: 'var(--card)',
            color: 'var(--text)',
            fontSize: 'var(--ui-label)',
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit'
          }}>
                  Cancel
                </button>
                <button type="button" onClick={saveDraft} disabled={saving} style={{
            padding: '10px',
            borderRadius: 9,
            border: 'none',
            background: PRIMARY_BACKGROUND,
            color: 'var(--text)',
            fontSize: 'var(--ui-label)',
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit',
            boxShadow: '0 4px 15px rgba(79,126,255,0.3)',
            opacity: saving ? 0.7 : 1
          }}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>}
          </div>
        </div>}

      
      {showAdd && <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 800,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-end',
      alignItems: 'center'
    }}>
          <div onClick={() => setShowAdd(false)} style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(4px)'
      }} />
          <div className="record-sheet" role="dialog" aria-modal="true" aria-label="Add tender" style={{
        position: 'relative',
        background: 'var(--card)',
        borderRadius: '18px 18px 0 0',
        border: '1px solid var(--border)',
        borderBottom: 'none',
        padding: '12px 16px 16px',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
        width: '100%',
        maxWidth: 560,
        maxHeight: '100dvh',
        overflow: 'hidden'
      }}>
            <div style={{
          width: 36,
          height: 3,
          background: 'var(--border)',
          borderRadius: 2,
          margin: '0 auto 10px'
        }} />
            <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 10
        }}>
              <h3 style={{
            fontSize: 'var(--ui-text)',
            fontWeight: 600,
            color: 'var(--text)',
            margin: 0
          }}>Add Tender</h3>
              <button aria-label="Close form" onClick={() => setShowAdd(false)} style={{
            background: 'none',
            border: 'none',
            color: 'var(--text)',
            cursor: 'pointer',
            padding: 4,
            opacity: 0.7
          }}>
                <X size={18} />
              </button>
            </div>

            <TenderFields form={addForm} editMode onChange={(field, val) => setAddForm(p => ({
          ...p,
          [field]: val
        }))} />

            <button type="button" onClick={submitAdd} disabled={savingAdd} style={{
          width: '100%',
          marginTop: 12,
          padding: '11px',
          borderRadius: 9,
          border: 'none',
          background: PRIMARY_BACKGROUND,
          color: 'var(--text)',
          fontSize: 'var(--ui-text)',
          fontWeight: 600,
          cursor: 'pointer',
          fontFamily: 'inherit',
          boxShadow: '0 4px 15px rgba(79,126,255,0.3)',
          opacity: savingAdd ? 0.7 : 1
        }}>
              {savingAdd ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>}

      
      {deleteTarget && <div onClick={e => {
      if (e.target === e.currentTarget) setDeleteTarget(null);
    }} style={{
      position: 'fixed',
      inset: 0,
      zIndex: 100000,
      background: 'rgba(0,0,0,.7)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20
    }}>
          <div style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        width: '100%',
        maxWidth: 340,
        padding: 22
      }}>
            <h3 style={{
          textAlign: 'center',
          fontSize: '1rem',
          fontWeight: 600,
          marginBottom: 8,
          color: 'var(--text)'
        }}>Delete Tender?</h3>
            <p style={{
          textAlign: 'center',
          fontSize: 'var(--ui-label)',
          fontWeight: 600,
          color: 'var(--text)',
          marginBottom: 4
        }}>{deleteTarget.title}</p>
            <p style={{
          textAlign: 'center',
          fontSize: 'var(--ui-label)',
          color: 'var(--text)',
          opacity: 0.6,
          marginBottom: 20
        }}>{deleteTarget.organization || ''}</p>
            <div style={{
          display: 'flex',
          gap: 10
        }}>
              <button onClick={() => setDeleteTarget(null)} style={{
            flex: 1,
            padding: '11px',
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'var(--card)',
            color: 'var(--text)',
            fontSize: 'var(--ui-label)',
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit'
          }}>
                Cancel
              </button>
              <button onClick={confirmDelete} style={{
            flex: 1,
            padding: '11px',
            borderRadius: 10,
            border: 'none',
            background: PRIMARY_BACKGROUND,
            color: 'var(--text)',
            fontSize: 'var(--ui-label)',
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit',
            boxShadow: '0 4px 15px rgba(79,126,255,0.3)'
          }}>
                Delete
              </button>
            </div>
          </div>
        </div>}
    </>;
}
