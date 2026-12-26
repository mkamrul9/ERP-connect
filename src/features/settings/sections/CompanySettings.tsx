'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { timeZones } from '@/features/auth/SetupForm';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { currencies } from '@/shared/workspace';
import type { WorkspaceProfile } from '@/shared/workspace';
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export default function CompanySettings({ notify }: { notify: (text: string) => void }) {
  const { workspace, refresh } = useAuth();
  const [form, setForm] = useState<WorkspaceProfile>(workspace);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: keyof WorkspaceProfile) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  const weekend = form.weekend_days.split(',').filter(Boolean);
  const toggleDay = (day: string) => setForm({ ...form, weekend_days: (weekend.includes(day) ? weekend.filter(item => item !== day) : [...weekend, day]).sort().join(',') });
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/workspace', 'PUT', form);
      notify('Company details saved.');
      await refresh();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return <form className="overview-panel form-panel" onSubmit={save}><h2>Company details</h2><p className="panel-note">Shown in the app and on your invoices and quotes.</p>{error && <div className="form-error" role="alert">{error}</div>}
    <div className="form-grid"><label className="form-field full">Company name *<input required maxLength={150} {...field('company_name')} /></label>
      <label className="form-field">Email<input type="email" {...field('company_email')} /></label><label className="form-field">Phone<input type="tel" maxLength={60} {...field('company_phone')} /></label>
      <label className="form-field full">Address<textarea rows={2} maxLength={500} {...field('company_address')} /></label></div>
    <h3>Region</h3><div className="form-grid"><label className="form-field">Currency<select {...field('currency')}>{[...new Set([form.currency, ...currencies])].map(code => <option key={code}>{code}</option>)}</select></label><label className="form-field">Time zone<select {...field('timezone')}>{[...new Set([form.timezone, ...timeZones()])].map(zone => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}</select></label>
      <fieldset className="form-field full"><legend>Weekend</legend><div className="day-picker">{days.map((day, index) => <label key={day}><input type="checkbox" checked={weekend.includes(String(index))} onChange={() => toggleDay(String(index))} />{day.slice(0, 3)}</label>)}</div></fieldset></div>
    <h3>Invoices</h3><div className="form-grid"><label className="form-field">Tax name<input maxLength={30} placeholder="VAT, GST…" {...field('tax_label')} /></label><label className="form-field">Usual tax rate (%)<input type="number" min="0" max="100" step="any" {...field('default_tax_rate')} /></label><label className="form-field full">Tax registration number<input maxLength={80} {...field('tax_id')} /></label><label className="form-field full">Text at the bottom<textarea rows={2} maxLength={500} {...field('invoice_footer')} /></label></div>
    <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button></div></form>;
}
