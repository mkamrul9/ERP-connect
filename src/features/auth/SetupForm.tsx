'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/http';
import { currencies } from '@/shared/workspace';
const currencyByZone: Record<string, string> = { 'Asia/Dhaka': 'BDT', 'Asia/Kolkata': 'INR', 'Asia/Karachi': 'PKR', 'Europe/London': 'GBP', 'Asia/Dubai': 'AED', 'Asia/Riyadh': 'SAR', 'Asia/Singapore': 'SGD', 'Asia/Tokyo': 'JPY', 'Africa/Lagos': 'NGN' };
export const timeZones = () => typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['UTC', 'Asia/Dhaka', 'Europe/London', 'America/New_York'];
export default function SetupForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ company_name: '', currency: 'USD', timezone: 'UTC', name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setForm(previous => ({ ...previous, timezone: zone, currency: currencyByZone[zone] || (zone.startsWith('Europe/') ? 'EUR' : 'USD') }));
  }, []);
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/setup', 'POST', form);
      onDone();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return <form onSubmit={submit}><h2>Set up your workspace</h2><p>You’ll be the first administrator. You can change the company details later.</p>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="form-grid"><label className="form-field full">Company name<input required maxLength={150} autoComplete="organization" {...field('company_name')} /></label>
      <label className="form-field">Currency<select {...field('currency')}>{currencies.map(code => <option key={code}>{code}</option>)}</select></label>
      <label className="form-field">Time zone<select {...field('timezone')}>{[...new Set([form.timezone, ...timeZones()])].map(zone => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="form-field full">Your name<input required maxLength={150} autoComplete="name" {...field('name')} /></label>
      <label className="form-field full">Work email<input type="email" required autoComplete="username" {...field('email')} /></label>
      <label className="form-field full">Password<input type="password" required minLength={8} autoComplete="new-password" {...field('password')} /><small>At least 8 characters</small></label></div>
    <button className="btn btn-primary login-submit" disabled={busy}>{busy ? 'Creating workspace…' : 'Create workspace'}</button></form>;
}
