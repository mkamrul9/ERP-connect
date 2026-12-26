'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
export default function PasswordDialog({ required, onClose }: { required?: boolean; onClose: () => void }) {
  const { refresh, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/auth/password', 'POST', { current_password: current, new_password: next });
      await refresh();
      onClose();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return <Dialog title={required ? 'Choose your own password' : 'Change password'} onClose={required ? () => {} : onClose} hideClose={Boolean(required)}><form onSubmit={save}>
    {required && <p className="dialog-note">You signed in with a temporary password. Choose a new one to continue.</p>}
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="form-grid"><label className="form-field full">Current password<input type="password" autoComplete="current-password" required value={current} onChange={event => setCurrent(event.target.value)} /></label>
    <label className="form-field full">New password<input type="password" autoComplete="new-password" minLength={8} required value={next} onChange={event => setNext(event.target.value)} /><small>At least 8 characters. A short phrase works well.</small></label></div>
    <div className="dialog-footer"><button type="button" className="btn btn-sec" onClick={required ? logout : onClose}>{required ? 'Sign out' : 'Cancel'}</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button></div>
  </form></Dialog>;
}
