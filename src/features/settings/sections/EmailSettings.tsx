'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
export default function EmailSettings({ notify }: { notify: (text: string) => void }) {
  const { user } = useAuth();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [form, setForm] = useState({ api_key: '', sender_email: '' });
  const [to, setTo] = useState(user?.email || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const receive = (value: { configured: boolean; sender_email: string }) => {
    setConfigured(value.configured);
    setForm({ api_key: '', sender_email: value.sender_email });
  };
  useEffect(() => {
    api('/api/settings/email').then(receive).catch(failure => setError(errorText(failure)));
  }, []);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      receive(await api('/api/settings/email', 'POST', form));
      notify('Email settings saved.');
    });
  };
  const test = () => run(async () => {
    const result = await api('/api/test-email', 'POST', { to });
    if (!result.success) throw new Error('The email service did not accept the message. Check the key and the sender address.');
    notify(`Test email sent to ${to}.`);
  });
  return <form className="overview-panel form-panel" onSubmit={save}><h2>Email {configured !== null && <span className={`status-pill ${configured ? 'positive' : 'warning'}`}>{configured ? 'Connected' : 'Not set up'}</span>}</h2><p className="panel-note">Sends reminders and updates through a Brevo account. Until it is connected, everything still appears under the bell in the app.</p>{error && <div className="form-error" role="alert">{error}</div>}
    <div className="form-grid"><label className="form-field full">Brevo API key<input type="password" autoComplete="off" placeholder={configured ? 'Saved. Enter a new key to replace it' : ''} required={configured === false} value={form.api_key} onChange={event => setForm({ ...form, api_key: event.target.value })} /></label><label className="form-field full">Sender email<input type="email" required value={form.sender_email} onChange={event => setForm({ ...form, sender_email: event.target.value })} /><small>Use an address you have verified with Brevo.</small></label></div>
    <div className="form-actions"><button className="btn btn-primary" disabled={busy}>Save email settings</button></div>
    {configured && <><h3>Send a test</h3><div className="inline-form"><input aria-label="Send test email to" type="email" value={to} onChange={event => setTo(event.target.value)} /><button type="button" className="btn btn-sec" disabled={busy || !to} onClick={test}>Send test</button></div></>}
  </form>;
}
