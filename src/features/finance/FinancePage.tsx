'use client';

import { checkedFetch as fetch } from '@/lib/http';
import PageHeader from '@/components/ui/PageHeader';
import BusinessRecordsTable from '@/components/data/BusinessRecordsTable';
import useCreateShortcut from '@/hooks/useCreateShortcut';
import useRecordShortcut from '@/hooks/useRecordShortcut';
import useDialogFocus from '@/hooks/useDialogFocus';
import ExpenseAnalytics from '@/features/finance/components/ExpenseAnalytics';
import { useState, useCallback, useEffect } from 'react';
import { Pencil, Trash2, X, Plus } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import { useAuth } from '@/providers/AuthProvider';
import { EMPTY_EXPENSE_FORM, fieldInputStyle, PRIMARY_TINT, PRIMARY_COLOR, PRIMARY_BACKGROUND } from '@/features/finance/expense.constants';
import type { ExpenseForm } from '@/features/finance/expense.types';
import { expenseToForm, fmtDate } from '@/features/finance/expense.utils';
import { formatMoney, workspaceDate } from '@/shared/workspace';
import { ExpenseFields } from '@/features/finance/components/ExpenseFields';
export default function FinancePage() {
  const { user } = useAuth();
  const curMonth = workspaceDate().slice(0, 7);
  const [tab, setTab] = useState<'list' | 'analytics'>('list');
  const [month, setMonth] = useState(curMonth);
  useEffect(() => {
    const value = new URL(window.location.href).searchParams.get('month');
    if (value && /^\d{4}-\d{2}$/.test(value)) setMonth(value);
  }, []);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [draft, setDraft] = useState<ExpenseForm>(EMPTY_EXPENSE_FORM);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  useCreateShortcut(setShowAdd);
  const [addForm, setAddForm] = useState<ExpenseForm>(EMPTY_EXPENSE_FORM);
  const [savingAdd, setSavingAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  function showToast(m: string) {
    setToast(m);
    setTimeout(() => setToast(''), 2600);
  }
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/expenses?month=' + month);
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setExpenses(list);
    } catch {
      showToast('Error loading expenses.');
    }
    setLoading(false);
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);
  useRecordShortcut(expenses, openDetail);
  function openDetail(exp: any) {
    setSelected(exp);
    setDraft(expenseToForm(exp));
    setEditMode(false);
  }
  function closeDetail() {
    setSelected(null);
    setEditMode(false);
  }
  async function saveDraft() {
    if (!selected) return;
    if (!draft.amount || isNaN(Number(draft.amount)) || Number(draft.amount) <= 0) {
      showToast('Enter a valid amount.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/expenses/' + selected.id, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: Number(draft.amount),
          description: draft.description,
          expense_date: draft.date,
          company_name: draft.company_name,
          expense_head: draft.expense_head,
          payment_method: draft.payment_method
        })
      });
      if (!res.ok) throw new Error('Failed');
      const updated = await res.json();
      showToast('Expense updated.');
      setEditMode(false);
      await load();
      setSelected(updated);
      setDraft(expenseToForm(updated));
    } catch {
      showToast('Error saving expense.');
    } finally {
      setSaving(false);
    }
  }
  async function submitAdd() {
    if (!addForm.amount || isNaN(Number(addForm.amount)) || Number(addForm.amount) <= 0) {
      showToast('Enter a valid amount.');
      return;
    }
    setSavingAdd(true);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: Number(addForm.amount),
          description: addForm.description,
          expense_date: addForm.date,
          company_name: addForm.company_name,
          expense_head: addForm.expense_head,
          payment_method: addForm.payment_method,
          entered_by: user?.id,
          category_id: null
        })
      });
      if (!res.ok) throw new Error('Failed');
      showToast('Expense saved.');
      setShowAdd(false);
      setAddForm({
        ...EMPTY_EXPENSE_FORM,
        date: workspaceDate()
      });
      if (addForm.date.substring(0, 7) === month) load();else setMonth(addForm.date.substring(0, 7));
    } catch {
      showToast('Error saving expense.');
    } finally {
      setSavingAdd(false);
    }
  }
  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await fetch('/api/expenses/' + deleteTarget.id, {
        method: 'DELETE'
      });
      showToast('Expense deleted.');
      setDeleteTarget(null);
      closeDetail();
      load();
    } catch {
      showToast('Error deleting.');
    }
  }
  const active = selected ? expenses.find(e => e.id === selected.id) || selected : null;
  useDialogFocus(!!selected || showAdd, () => {
    if (!saving && !savingAdd) {
      setSelected(null);
      setShowAdd(false);
    }
  });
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
      padding: '12px 14px 100px',
      overflowY: 'auto',
      height: 'calc(100dvh - 56px)',
      boxSizing: 'border-box'
    }}>
        <PageHeader title="Expenses" description="Record expenses and review spending."><button className="btn btn-primary" onClick={() => {
          setAddForm(EMPTY_EXPENSE_FORM);
          setShowAdd(true);
        }}><Plus size={14} />Add expense</button></PageHeader>

        <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14
      }}>
          <label style={{
          fontSize: 'var(--ui-label)',
          fontWeight: 600,
          color: 'var(--muted)',
        }}>
            Month
          </label>
          <input aria-label="Expense month" type="month" value={month} onChange={e => setMonth(e.target.value)} style={{
          ...fieldInputStyle,
          width: 'auto',
          minWidth: 150
        }} />
        </div>

        <div className="tabs" style={{
        display: 'flex',
        gap: 20,
        marginBottom: 20,
        borderBottom: '1px solid var(--border)'
      }}>
          <button type="button" onClick={() => setTab('list')} style={{
          padding: '10px 10px',
          fontSize: 'var(--ui-label)',
          fontWeight: tab === 'list' ? 700 : 500,
          color: tab === 'list' ? 'var(--primary)' : 'var(--muted)',
          borderBottom: tab === 'list' ? '2px solid var(--primary)' : '2px solid transparent',
          cursor: 'pointer',
          transition: 'all 0.15s'
        }}>
            Expenses</button>
          <button type="button" onClick={() => setTab('analytics')} style={{
          padding: '10px 10px',
          fontSize: 'var(--ui-label)',
          fontWeight: tab === 'analytics' ? 700 : 500,
          color: tab === 'analytics' ? 'var(--primary)' : 'var(--muted)',
          borderBottom: tab === 'analytics' ? '2px solid var(--primary)' : '2px solid transparent',
          cursor: 'pointer',
          transition: 'all 0.15s'
        }}>
            Spending insights</button>
        </div>

        {tab === 'list' ? <>
            {loading ? <div style={{
          textAlign: 'center',
          padding: 48,
          color: 'var(--text)',
          opacity: 0.6,
          fontSize: 'var(--ui-label)'
        }}>Loading...</div> : <BusinessRecordsTable kind="accounts" records={expenses} onOpen={openDetail} />}
          </> : <ExpenseAnalytics expenses={expenses} month={month} />}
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
              {!editMode && <button aria-label="Edit record" onClick={() => setEditMode(true)} style={{
            background: PRIMARY_TINT,
            border: 'none',
            color: PRIMARY_COLOR,
            width: 34,
            height: 34,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}>
                  <Pencil size={15} />
                </button>}
              {!editMode && <button aria-label="Delete record" onClick={() => {
            setDeleteTarget(active);
            closeDetail();
          }} style={{
            background: 'rgba(239,68,68,0.12)',
            border: 'none',
            color: '#ef4444',
            width: 34,
            height: 34,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}>
                  <Trash2 size={15} />
                </button>}
              <button aria-label="Close record details" onClick={closeDetail} style={{
            background: 'rgba(255,255,255,0.08)',
            border: 'none',
            color: 'var(--muted)',
            width: 34,
            height: 34,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}>
                <X size={16} />
              </button>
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
              {editMode ? 'Edit Expense' : 'Expense Details'}
            </div>

            <ExpenseFields form={draft} editMode={editMode} onChange={(field, val) => setDraft(prev => ({
          ...prev,
          [field]: val
        }))} viewSource={editMode ? undefined : active} />

            {editMode && <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          marginTop: 12
        }}>
                <button type="button" onClick={() => {
            setDraft(expenseToForm(active));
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
          <div className="record-sheet" role="dialog" aria-modal="true" aria-label="Add expense" style={{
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
          }}>Add Expense</h3>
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

            <ExpenseFields form={addForm} editMode onChange={(field, val) => setAddForm(p => ({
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
        }}>Delete Expense?</h3>
            <p style={{
          textAlign: 'center',
          fontSize: 'var(--ui-label)',
          color: 'var(--text)',
          marginBottom: 4
        }}>{fmtDate(deleteTarget.expense_date)}</p>
            <p style={{
          textAlign: 'center',
          fontSize: '1rem',
          fontWeight: 600,
          color: 'var(--text)',
          marginBottom: 20
        }}>{formatMoney(deleteTarget.amount)}</p>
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
