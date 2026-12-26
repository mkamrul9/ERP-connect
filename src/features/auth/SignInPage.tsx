'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import BrandMark from '@/components/layout/BrandMark';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import SetupForm from './SetupForm';
export default function SignInPage() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<{ needs_setup: boolean; demo: boolean; company_name: string } | null>(null);
  const [form, setForm] = useState({ email: '', password: '' });
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/setup/status').then(setStatus).catch(failure => setError(errorText(failure)));
  }, []);
  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/api/auth/login', 'POST', form);
      await refresh();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  const named = status && !status.needs_setup && status.company_name !== 'My workspace';
  return <main className="login-page">
    <section className="login-story"><div className="login-brand"><BrandMark size={34} /><strong>ERP-connect</strong></div><h1>The day’s work,<br />in one place.</h1><ul><li>Tasks, attendance and time off for the whole team</li><li>Customers, quotes, invoices and payments</li><li>Expenses, tenders, meetings and renewals</li><li>An AI assistant that runs on your own machine</li></ul></section>
    <section className="login-form-panel"><div className="login-form-content"><div className="login-mobile-brand"><BrandMark size={34} /><strong>ERP-connect</strong></div>
      {status?.needs_setup ? <SetupForm onDone={refresh} /> : <form onSubmit={submit}><h2>Sign in</h2><p>{named ? `to ${status.company_name}` : 'to your workspace'}</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <label className="form-field">Work email<input type="email" autoComplete="username" required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
        <label className="form-field">Password<span className="password-field"><input type={visible ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /><button className="icon-button" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
        <button className="btn btn-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {status?.demo ? <div className="login-demo"><p>This is a demo with sample data. Fill in an account:</p><div><button type="button" className="btn btn-sec" onClick={() => setForm({ email: 'admin@erp.com', password: 'admin123' })}>Administrator</button><button type="button" className="btn btn-sec" onClick={() => setForm({ email: 'employee@erp.com', password: 'emp123' })}>Team member</button></div></div> : <p className="login-help">Forgot your password? An administrator can set a new one in Settings.</p>}
      </form>}
    </div></section>
  </main>;
}
